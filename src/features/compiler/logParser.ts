import type { CompilerDiagnostic } from './types';

/**
 * Pure TeX / LaTeX / BibTeX log parser extracting structured errors & warnings
 * with file names and line numbers for clickable jump-to-line navigation.
 */
export function parseTexLog(
  rawLog: string,
  defaultFile = 'main.tex',
): CompilerDiagnostic[] {
  const lines = rawLog.replace(/\r\n/g, '\n').split('\n');
  const diagnostics: CompilerDiagnostic[] = [];
  let seq = 0;

  const pushDiag = (
    item: Omit<CompilerDiagnostic, 'id'>,
  ) => {
    seq += 1;
    diagnostics.push({ id: `diag-${seq}`, ...item });
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const nextLine = lines[i + 1] ?? '';
    const next2 = lines[i + 2] ?? '';

    // 1. Undefined control sequence (! Undefined control sequence. \n l.14 \badcmd)
    if (/^!\s*Undefined control sequence\.?/i.test(line)) {
      const locMatch =
        nextLine.match(/^l\.(\d+)\s*(.*)$/) ??
        next2.match(/^l\.(\d+)\s*(.*)$/);
      const lineNum = locMatch ? Number(locMatch[1]) : null;
      const snippet = locMatch?.[2]?.trim() ?? '';
      pushDiag({
        severity: 'error',
        code: 'undefined-control-sequence',
        file: defaultFile,
        line: lineNum,
        message: snippet
          ? `Lệnh chưa được định nghĩa: ${snippet}`
          : 'Lệnh LaTeX chưa được định nghĩa (Undefined control sequence).',
        raw: [line, locMatch ? locMatch[0] : ''].filter(Boolean).join('\n'),
      });
      continue;
    }

    // 2. Missing } inserted / Runaway argument / Too many }'s
    if (
      /^!\s*Missing \} inserted\.?/i.test(line) ||
      /^!\s*Too many \}'s\.?/i.test(line) ||
      /^Runaway argument\?/i.test(line)
    ) {
      const locMatch =
        nextLine.match(/^l\.(\d+)\s*(.*)$/) ??
        next2.match(/^l\.(\d+)\s*(.*)$/) ??
        (lines[i + 3] ?? '').match(/^l\.(\d+)\s*(.*)$/);
      const lineNum = locMatch ? Number(locMatch[1]) : null;
      pushDiag({
        severity: 'error',
        code: 'missing-brace',
        file: defaultFile,
        line: lineNum,
        message: 'Thiếu hoặc dư dấu ngoặc nhọn "}" trong khối lệnh LaTeX.',
        raw: [line, locMatch ? locMatch[0] : ''].filter(Boolean).join('\n'),
      });
      continue;
    }

    // 3. Missing package / File `foo.sty' not found
    const missingPkgMatch = line.match(
      /LaTeX Error:\s*File `([^']+)' not found/i,
    );
    if (missingPkgMatch) {
      const locMatch =
        nextLine.match(/^l\.(\d+)/) ??
        next2.match(/^l\.(\d+)/) ??
        (lines[i + 3] ?? '').match(/^l\.(\d+)/);
      pushDiag({
        severity: 'error',
        code: 'missing-package',
        file: defaultFile,
        line: locMatch ? Number(locMatch[1]) : null,
        message: `Không tìm thấy gói/tệp "${missingPkgMatch[1]}".`,
        raw: line,
      });
      continue;
    }

    // 4. Overfull \hbox (badness / pt too wide)
    const overfullMatch = line.match(
      /^Overfull \\hbox \(([\d.]+pt too wide)\).*?at lines? (\d+)(?:--(\d+))?/i,
    );
    if (overfullMatch) {
      pushDiag({
        severity: 'warning',
        code: 'overfull-hbox',
        file: defaultFile,
        line: Number(overfullMatch[2]),
        message: `Tràn lề ngang (${overfullMatch[1]}) tại dòng ${overfullMatch[2]}.`,
        raw: line,
      });
      continue;
    }

    // 5. Undefined reference (`eq:foo' on page 1 undefined on input line 24)
    const undefRefMatch = line.match(
      /LaTeX Warning:\s*Reference `([^']+)'(?: on page \d+)? undefined on input line (\d+)/i,
    );
    if (undefRefMatch) {
      pushDiag({
        severity: 'warning',
        code: 'undefined-reference',
        file: defaultFile,
        line: Number(undefRefMatch[2]),
        message: `Tham chiếu chưa được định nghĩa: \\ref{${undefRefMatch[1]}}.`,
        raw: line,
      });
      continue;
    }

    // 6. Undefined citation (`knuth1984' on page 1 undefined on input line 30)
    const undefCiteMatch = line.match(
      /LaTeX Warning:\s*Citation `([^']+)'(?: on page \d+)? undefined on input line (\d+)/i,
    );
    if (undefCiteMatch) {
      pushDiag({
        severity: 'warning',
        code: 'undefined-citation',
        file: defaultFile,
        line: Number(undefCiteMatch[2]),
        message: `Trích dẫn chưa có trong file .bib: \\cite{${undefCiteMatch[1]}}.`,
        raw: line,
      });
      continue;
    }

    // 7. Generic ! LaTeX Error: ...
    const genericError = line.match(/^!\s*(.+)$/);
    if (genericError) {
      const locMatch =
        nextLine.match(/^l\.(\d+)\s*(.*)$/) ??
        next2.match(/^l\.(\d+)\s*(.*)$/);
      pushDiag({
        severity: 'error',
        code: 'general-error',
        file: defaultFile,
        line: locMatch ? Number(locMatch[1]) : null,
        message: genericError[1].trim(),
        raw: [line, locMatch ? locMatch[0] : ''].filter(Boolean).join('\n'),
      });
    }
  }

  return diagnostics;
}
