import type { ParsedPreviewBlock } from './types';

/**
 * Transliterates Vietnamese diacritics to clean ASCII for built-in PDF Helvetica/Times Type1 fonts
 * when generating fallback PDF bytes without embedded TrueType fonts.
 */
function toPdfWinAnsiSafe(text: string): string {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
  // Keep printable ASCII 32..126 and escape PDF parens/backslashes
  return normalized
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) {
    lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

interface PdfLine {
  font: 'F1' | 'F2' | 'F3'; // F1=Times-Roman, F2=Times-Bold, F3=Courier
  size: number;
  text: string;
  indent: number;
  spaceBefore: number;
  spaceAfter: number;
  center?: boolean;
}

/**
 * Generates a real, standards-compliant multi-page A4 %PDF-1.4 binary Uint8Array
 * from parsed LaTeX document blocks so pdfjs-dist renders genuine PDF pages
 * and Export .pdf outputs a valid document even when WASM TeX Live is offline.
 */
export function buildSimplePdfBytes(blocks: ParsedPreviewBlock[]): Uint8Array {
  const layoutLines: PdfLine[] = [];

  for (const block of blocks) {
    switch (block.type) {
      case 'title':
        for (const l of wrapLines(block.text ?? 'Untitled', 52)) {
          layoutLines.push({
            font: 'F2',
            size: 18,
            text: l,
            indent: 0,
            spaceBefore: 4,
            spaceAfter: 6,
            center: true,
          });
        }
        break;
      case 'meta':
        layoutLines.push({
          font: 'F1',
          size: 11,
          text: block.text ?? '',
          indent: 0,
          spaceBefore: 0,
          spaceAfter: 12,
          center: true,
        });
        break;
      case 'abstract':
        layoutLines.push({
          font: 'F2',
          size: 11,
          text: 'Abstract',
          indent: 30,
          spaceBefore: 6,
          spaceAfter: 4,
          center: true,
        });
        for (const l of wrapLines(block.text ?? '', 72)) {
          layoutLines.push({
            font: 'F1',
            size: 10,
            text: l,
            indent: 30,
            spaceBefore: 0,
            spaceAfter: 3,
          });
        }
        layoutLines.push({
          font: 'F1',
          size: 6,
          text: '',
          indent: 0,
          spaceBefore: 0,
          spaceAfter: 6,
        });
        break;
      case 'section':
        layoutLines.push({
          font: 'F2',
          size: 14,
          text: block.text ?? '',
          indent: 0,
          spaceBefore: 12,
          spaceAfter: 6,
        });
        break;
      case 'subsection':
        layoutLines.push({
          font: 'F2',
          size: 12,
          text: block.text ?? '',
          indent: 0,
          spaceBefore: 9,
          spaceAfter: 4,
        });
        break;
      case 'theorem':
        layoutLines.push({
          font: 'F2',
          size: 11,
          text: `${block.label ?? 'Theorem'}.`,
          indent: 12,
          spaceBefore: 8,
          spaceAfter: 2,
        });
        for (const l of wrapLines(block.text ?? '', 78)) {
          layoutLines.push({
            font: 'F1',
            size: 11,
            text: l,
            indent: 12,
            spaceBefore: 0,
            spaceAfter: 3,
          });
        }
        break;
      case 'math':
        for (const l of wrapLines(block.text ?? '', 68)) {
          layoutLines.push({
            font: 'F3',
            size: 10.5,
            text: l,
            indent: 24,
            spaceBefore: 4,
            spaceAfter: 4,
          });
        }
        break;
      case 'list':
        for (const item of block.items ?? []) {
          const wrapped = wrapLines(`- ${item}`, 76);
          wrapped.forEach((l, idx) => {
            layoutLines.push({
              font: 'F1',
              size: 11,
              text: idx === 0 ? l : `  ${l}`,
              indent: 18,
              spaceBefore: idx === 0 ? 2 : 0,
              spaceAfter: 2,
            });
          });
        }
        break;
      case 'table':
        if (block.caption) {
          layoutLines.push({
            font: 'F2',
            size: 10,
            text: `Table: ${block.caption}`,
            indent: 0,
            spaceBefore: 8,
            spaceAfter: 4,
          });
        }
        for (const row of block.rows ?? []) {
          layoutLines.push({
            font: 'F3',
            size: 9.5,
            text: row.join('   |   '),
            indent: 12,
            spaceBefore: 2,
            spaceAfter: 2,
          });
        }
        break;
      case 'figure':
        layoutLines.push({
          font: 'F2',
          size: 10,
          text: `[Figure: ${block.caption ?? block.text ?? 'Image'}]`,
          indent: 12,
          spaceBefore: 8,
          spaceAfter: 6,
          center: true,
        });
        break;
      case 'bibliography':
        layoutLines.push({
          font: 'F2',
          size: 13,
          text: 'References',
          indent: 0,
          spaceBefore: 12,
          spaceAfter: 6,
        });
        for (const ref of block.items ?? []) {
          for (const l of wrapLines(ref, 78)) {
            layoutLines.push({
              font: 'F1',
              size: 10,
              text: l,
              indent: 14,
              spaceBefore: 1,
              spaceAfter: 2,
            });
          }
        }
        break;
      default:
        for (const l of wrapLines(block.text ?? '', 82)) {
          layoutLines.push({
            font: 'F1',
            size: 11,
            text: l,
            indent: 0,
            spaceBefore: 0,
            spaceAfter: 4,
          });
        }
        break;
    }
  }

  if (layoutLines.length === 0) {
    layoutLines.push({
      font: 'F1',
      size: 12,
      text: '(Empty LaTeX document)',
      indent: 0,
      spaceBefore: 0,
      spaceAfter: 4,
    });
  }

  // Paginate onto A4 (595 x 842 pt)
  const pageWidth = 595;
  const pageHeight = 842;
  const marginX = 64;
  const topY = pageHeight - 68;
  const bottomY = 64;

  const pageStreams: string[] = [];
  let cmds: string[] = [];
  let y = topY;

  const flushPage = (pageNum: number) => {
    // Page number footer
    cmds.push(
      `BT /F1 9 Tf ${Math.round(pageWidth / 2 - 6)} 36 Td (${pageNum}) Tj ET`,
    );
    pageStreams.push(cmds.join('\n'));
    cmds = [];
    y = topY;
  };

  for (const line of layoutLines) {
    const needed = line.spaceBefore + line.size + line.spaceAfter;
    if (y - needed < bottomY && cmds.length > 0) {
      flushPage(pageStreams.length + 1);
    }
    y -= line.spaceBefore + line.size;
    if (line.text) {
      const safe = toPdfWinAnsiSafe(line.text);
      const estWidth = safe.length * line.size * 0.48;
      const x = line.center
        ? Math.max(marginX, Math.round((pageWidth - estWidth) / 2))
        : marginX + line.indent;
      cmds.push(`BT /${line.font} ${line.size} Tf ${x} ${Math.round(y)} Td (${safe}) Tj ET`);
    }
    y -= line.spaceAfter;
  }
  flushPage(pageStreams.length + 1);

  // Assemble valid PDF 1.4 objects
  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: F1, 4: F2, 5: F3
  const pageObjStart = 6;
  const pageObjNums: number[] = [];

  for (let i = 0; i < pageStreams.length; i += 1) {
    pageObjNums.push(pageObjStart + i * 2);
  }

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj`);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj`,
  );
  objects.push(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj`,
  );
  objects.push(
    `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>\nendobj`,
  );
  objects.push(
    `5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj`,
  );

  pageStreams.forEach((stream, idx) => {
    const pageObj = pageObjStart + idx * 2;
    const contentObj = pageObj + 1;
    objects.push(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj`,
    );
    objects.push(
      `${contentObj} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`,
    );
  });

  const encoder = new TextEncoder();
  const chunks: string[] = ['%PDF-1.4\n'];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;

  for (const obj of objects) {
    offsets.push(byteOffset);
    const serialized = `${obj}\n`;
    chunks.push(serialized);
    byteOffset += serialized.length;
  }

  const xrefOffset = byteOffset;
  chunks.push(`xref\n0 ${objects.length + 1}\n`);
  chunks.push(`0000000000 65535 f \n`);
  for (let i = 1; i <= objects.length; i += 1) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return encoder.encode(chunks.join(''));
}
