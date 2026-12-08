import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

function loadEngineFromIndexHtml() {
  const html = fs.readFileSync(path.resolve('index.html'), 'utf8');
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scriptMatches.length > 0, 'index.html should contain an inline <script>');
  const inlineCode = scriptMatches[scriptMatches.length - 1][1];
  const sandbox = {
    globalThis: {},
    Date,
    Math,
    Number,
    String,
    Object,
    Array,
    Set,
    Map,
    Error,
    JSON
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(inlineCode, sandbox);
  assert.ok(sandbox.__TeXTypeEngine, 'Engine should be exposed for testing');
  return sandbox.__TeXTypeEngine;
}

const engine = loadEngineFromIndexHtml();

test('seed cards parse cleanly with preserved backslashes via String.raw', () => {
  assert.equal(engine.SEEDS.length, 53);
  assert.equal(engine.SEEDS[0].id, 's0');
  assert.equal(engine.SEEDS[0].lv, 1);
  assert.equal(engine.SEEDS[0].name, 'Lũy thừa');
  assert.equal(engine.SEEDS[0].tex, 'x^{2}');

  const frac = engine.SEEDS.find((s) => s.name === 'Phân số');
  assert.equal(frac.tex, '\\frac{a}{b}');

  const matrix = engine.SEEDS.find((s) => s.name === 'Ma trận 2x2');
  assert.equal(matrix.tex, '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}');

  const taylor = engine.SEEDS.find((s) => s.name === 'Chuỗi Taylor');
  assert.equal(taylor.tex, 'f(x)=\\sum_{n=0}^{\\infty}\\frac{f^{(n)}(a)}{n!}(x-a)^{n}');
});

test('MathML grading strips annotation tags and compares rendered MathML', () => {
  const mockKatex = {
    renderToString(tex, opts) {
      assert.equal(opts.output, 'mathml');
      assert.equal(opts.throwOnError, true);
      assert.equal(opts.strict, false);
      if (tex === '\\bad{') throw new Error('ParseError');
      if (tex === '\\frac12' || tex === '\\frac{1}{2}') {
        return `<span class="katex"><math><semantics><mfrac><mn>1</mn><mn>2</mn></mfrac><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span>`;
      }
      if (tex === '\\le' || tex === '\\leq') {
        return `<span class="katex"><math><semantics><mo>≤</mo><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span>`;
      }
      return `<span class="katex"><math><semantics><mi>${tex}</mi><annotation encoding="application/x-tex">${tex}</annotation></semantics></math></span>`;
    }
  };

  assert.equal(engine.gradeAnswer('\\frac12', '\\frac{1}{2}', mockKatex), true);
  assert.equal(engine.gradeAnswer('\\le', '\\leq', mockKatex), true);
  assert.equal(engine.gradeAnswer('\\bad{', '\\frac{1}{2}', mockKatex), false);
  assert.equal(engine.gradeAnswer('   ', '\\frac{1}{2}', mockKatex), false);
  assert.equal(engine.gradeAnswer('x', 'y', mockKatex), false);
});

test('SM-2 scheduler handles new and learning card transitions', () => {
  const now = new Date('2026-12-07T10:00:00').getTime();
  const base = engine.makeCard('s0', 1, 'Lũy thừa', 'x^{2}');

  // new -> Lại: step 0, 1 min
  const rAgain = engine.scheduleCard(base, 1, now);
  assert.equal(rAgain.card.state, 'learn');
  assert.equal(rAgain.card.step, 0);
  assert.equal(rAgain.card.due, now + 60_000);
  assert.equal(rAgain.label, '1 phút');

  // new -> Khó: repeat current step (step 0, 1 min)
  const rHard = engine.scheduleCard(base, 2, now);
  assert.equal(rHard.card.state, 'learn');
  assert.equal(rHard.card.step, 0);
  assert.equal(rHard.card.due, now + 60_000);
  assert.equal(rHard.label, '1 phút');

  // new -> Tốt: step 1, 10 min
  const rGood1 = engine.scheduleCard(base, 3, now);
  assert.equal(rGood1.card.state, 'learn');
  assert.equal(rGood1.card.step, 1);
  assert.equal(rGood1.card.due, now + 10 * 60_000);
  assert.equal(rGood1.label, '10 phút');

  // learn step 1 -> Khó: repeat step 1 (10 min)
  const rHardStep1 = engine.scheduleCard(rGood1.card, 2, now);
  assert.equal(rHardStep1.card.state, 'learn');
  assert.equal(rHardStep1.card.step, 1);
  assert.equal(rHardStep1.label, '10 phút');

  // learn step 1 -> Tốt: graduate with ivl = 1 day
  const rGrad = engine.scheduleCard(rGood1.card, 3, now);
  assert.equal(rGrad.card.state, 'review');
  assert.equal(rGrad.card.ivl, 1);
  assert.equal(rGrad.card.step, 0);
  assert.equal(rGrad.label, '1 ngày');

  // new -> Dễ: graduate immediately with 4 days
  const rEasy = engine.scheduleCard(base, 4, now);
  assert.equal(rEasy.card.state, 'review');
  assert.equal(rEasy.card.ivl, 4);
  assert.equal(rEasy.label, '4 ngày');
});

test('SM-2 scheduler handles review lapses, relearn graduation, and ease floor', () => {
  const now = new Date('2026-12-07T10:00:00').getTime();
  const revCard = {
    ...engine.makeCard('s2', 1, 'Phân số', '\\frac{a}{b}'),
    state: 'review',
    ivl: 10,
    ease: 2.5,
    lapses: 0,
    relearn: 0
  };

  // Review Lại -> lapses++, ease - 0.2, ivl = round(10*0.5) = 5, learn relearn=1 step=1 due+10m
  const lapsed = engine.scheduleCard(revCard, 1, now);
  assert.equal(lapsed.card.lapses, 1);
  assert.equal(lapsed.card.ease, 2.3);
  assert.equal(lapsed.card.ivl, 5);
  assert.equal(lapsed.card.state, 'learn');
  assert.equal(lapsed.card.relearn, 1);
  assert.equal(lapsed.card.step, 1);
  assert.equal(lapsed.card.due, now + 10 * 60_000);
  assert.equal(lapsed.label, '10 phút');

  // Relearn step 1 -> Tốt keeps ivl (5) and clears relearn
  const regrad = engine.scheduleCard(lapsed.card, 3, now + 10 * 60_000);
  assert.equal(regrad.card.state, 'review');
  assert.equal(regrad.card.ivl, 5);
  assert.equal(regrad.card.relearn, 0);
  assert.equal(regrad.label, '5 ngày');

  // Review Khó / Tốt / Dễ
  const hard = engine.scheduleCard(revCard, 2, now);
  assert.equal(hard.card.ivl, 12);
  assert.equal(hard.card.ease, 2.35);

  const good = engine.scheduleCard(revCard, 3, now);
  assert.equal(good.card.ivl, 25);
  assert.equal(good.card.ease, 2.5);

  const easy = engine.scheduleCard(revCard, 4, now);
  assert.equal(easy.card.ivl, 33);
  assert.equal(easy.card.ease, 2.65);

  // Ease floor at 1.3
  const lowEase = { ...revCard, ease: 1.35 };
  assert.equal(engine.scheduleCard(lowEase, 1, now).card.ease, 1.3);
  assert.equal(engine.scheduleCard(lowEase, 2, now).card.ease, 1.3);
});

test('queue priority enforces learn now > review today > new (level order, max 10/day) > learn within 20m', () => {
  const now = new Date('2026-12-07T10:00:00').getTime();
  const today = engine.localDateStr(now);

  const state = {
    cards: {
      cLearnSoon: { ...engine.makeCard('cLearnSoon', 1, 'L1', 'a'), state: 'learn', due: now + 5 * 60_000 },
      cNewLv2: { ...engine.makeCard('cNewLv2', 2, 'N2', 'b'), state: 'new' },
      cNewLv1: { ...engine.makeCard('cNewLv1', 1, 'N1', 'c'), state: 'new' },
      cRevToday: { ...engine.makeCard('cRevToday', 3, 'R1', 'd'), state: 'review', ivl: 2, due: now + 3 * 3600_000 },
      cLearnNow: { ...engine.makeCard('cLearnNow', 4, 'L0', 'e'), state: 'learn', due: now - 1000 }
    },
    newToday: { d: today, n: 0 },
    log: {}
  };

  // 1. learn due now
  assert.equal(engine.pickNextCard(state, now).id, 'cLearnNow');

  // 2. review due today
  delete state.cards.cLearnNow;
  assert.equal(engine.pickNextCard(state, now).id, 'cRevToday');

  // 3. new ordered by level
  delete state.cards.cRevToday;
  assert.equal(engine.pickNextCard(state, now).id, 'cNewLv1');

  // 4. daily new cap reached -> falls back to learn within 20 minutes
  state.newToday.n = 10;
  assert.equal(engine.pickNextCard(state, now).id, 'cLearnSoon');

  // 5. learn beyond 20 minutes -> empty queue
  state.cards.cLearnSoon.due = now + 25 * 60_000;
  assert.equal(engine.pickNextCard(state, now), null);
  assert.equal(engine.getNextDueMs(state, now), 25 * 60_000);
});

test('mergeSeedCards preserves existing progress and streak/import validation work', () => {
  const now = new Date('2026-12-07T10:00:00').getTime();
  const existing = {
    cards: {
      s0: { ...engine.makeCard('s0', 1, 'Lũy thừa', 'x^{2}'), state: 'review', ivl: 25, ease: 2.6, due: now + 100_000 }
    },
    newToday: { d: '2026-12-07', n: 3 },
    log: {
      '2026-12-05': 4,
      '2026-12-06': 8,
      '2026-12-07': 2
    }
  };

  const merged = engine.mergeSeedCards(existing, now);
  assert.equal(Object.keys(merged.cards).length, 53);
  assert.equal(merged.cards.s0.state, 'review');
  assert.equal(merged.cards.s0.ivl, 25);
  assert.equal(merged.cards.s1.state, 'new');

  const stats = engine.computeStats(merged, now);
  assert.equal(stats.total, 53);
  assert.equal(stats.mature, 1);
  assert.equal(stats.reviewsToday, 2);
  assert.equal(stats.streak, 3);

  assert.equal(engine.validateImportPayload({ foo: 1 }).ok, false);
  assert.equal(engine.validateImportPayload({ cards: [] }).ok, false);
  assert.equal(engine.validateImportPayload({ cards: {} }).ok, true);
});

test('writing mode provides 6 real scientific paper excerpts with valid structure and notes', () => {
  assert.equal(engine.PAPER_EXCERPTS.length, 6);
  const titles = engine.PAPER_EXCERPTS.map((p) => p.title);
  assert.ok(titles.includes('Attention Is All You Need'));
  assert.ok(titles.includes('A Mathematical Theory of Communication'));
  assert.ok(titles.includes('Equilibrium Points in N-Person Games'));
  assert.ok(titles.includes('Batch Normalization: Accelerating Deep Network Training'));
  assert.ok(titles.includes('On the Electrodynamics of Moving Bodies'));
  assert.ok(titles.includes('Adam: A Method for Stochastic Optimization'));

  for (const p of engine.PAPER_EXCERPTS) {
    assert.ok(p.tex.length > 80);
    assert.ok(Array.isArray(p.notes) && p.notes.length >= 3);
  }
});

test('compareWritingSource tracks accuracy, errors, line/col location, and completion', () => {
  const target = '\\subsection{Test}\nWe have $x^{2}$.';

  const partial = engine.compareWritingSource('\\subsection{Test}\nWe', target);
  assert.equal(partial.complete, false);
  assert.equal(partial.errors, 0);
  assert.equal(partial.accuracy, 100);
  assert.equal(partial.firstError, null);

  const typo = engine.compareWritingSource('\\subsection{Test}\nWe xave', target);
  assert.equal(typo.complete, false);
  assert.equal(typo.errors, 1);
  assert.equal(typo.firstError.line, 2);
  assert.equal(typo.firstError.col, 4);
  assert.equal(typo.firstError.expected, 'h');
  assert.equal(typo.firstError.actual, 'x');

  const done = engine.compareWritingSource('\\subsection{Test}  \r\nWe have $x^{2}$.', target);
  assert.equal(done.complete, true);
  assert.equal(done.errors, 0);
  assert.equal(done.accuracy, 100);
});

test('renderAcademicLatex formats sections, equations, eqref, theorem, proof, cite, and escapes HTML', () => {
  const mockKatex = {
    renderToString(tex, opts) {
      return opts.displayMode ? `<span class="k-disp">${tex}</span>` : `<span class="k-in">${tex}</span>`;
    }
  };

  const vaswani = engine.PAPER_EXCERPTS[0];
  const html = engine.renderAcademicLatex(vaswani.tex, mockKatex);
  assert.ok(html.includes('<h4 class="paper-h2">Scaled Dot-Product Attention</h4>'));
  assert.ok(html.includes('<span class="paper-eq-num">(1)</span>'));
  assert.ok(html.includes('in&nbsp;(1)'));

  const nash = engine.PAPER_EXCERPTS[2];
  const nashHtml = engine.renderAcademicLatex(nash.tex, mockKatex);
  assert.ok(nashHtml.includes('Theorem 1 (Existence of Equilibrium).'));
  assert.ok(nashHtml.includes('<span class="paper-proof-head">Proof.</span>'));
  assert.ok(nashHtml.includes('<span class="paper-cite">[1]</span>'));

  // XSS safety check
  const xssHtml = engine.renderAcademicLatex('<script>alert(1)</script> $\\alpha$', mockKatex);
  assert.ok(!xssHtml.includes('<script>'));
  assert.ok(xssHtml.includes('&lt;script&gt;'));
});

