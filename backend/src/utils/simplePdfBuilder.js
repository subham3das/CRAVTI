/**
 * Zero-dependency PDF 1.4 Table Report Builder for backend GST report & Accountant ZIP exports.
 * Supports multi-page A4 Portrait / Landscape, Helvetica & Helvetica-Bold standard Type1 fonts,
 * styled headers, alternating rows, bold totals row, page numbers, and disclaimer footer.
 */

// Standard PDF WinAnsi-safe ASCII sanitizer (prevents broken glyphs in Helvetica Type1)
const pdfSafe = (value) =>
  String(value ?? '')
    .replace(/₹/g, 'Rs.')
    .replace(/–|—/g, '-')
    .replace(/•/g, '|')
    .replace(/[^\x20-\x7E]/g, ' ');

const pdfEsc = (value) =>
  pdfSafe(value)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');

const wrapText = (text, maxChars) => {
  const s = pdfSafe(text).trim();
  if (!s) return [''];
  if (maxChars <= 3) return [s.slice(0, maxChars)];
  const words = s.split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) {
      cur = w.length > maxChars ? w.slice(0, maxChars) : w;
    } else if (cur.length + 1 + w.length <= maxChars) {
      cur = `${cur} ${w}`;
    } else {
      lines.push(cur);
      cur = w.length > maxChars ? w.slice(0, maxChars) : w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
};

const formatCellValue = (val, col) => {
  if (val === null || val === undefined || val === '') return '';
  if (col?.type === 'number') {
    const n = Number(val);
    return Number.isFinite(n)
      ? n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '0.00';
  }
  if (col?.type === 'integer') {
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n).toLocaleString('en-IN') : '0';
  }
  return String(val);
};

/**
 * Generates a valid multi-page PDF Buffer from structured report table data.
 */
export const buildTablePdfBuffer = ({
  title = 'GST Report',
  subtitle = '',
  restaurantName = '',
  periodLabel = '',
  metadataLines = [],
  columns = [],
  rows = [],
  totalsRow = null,
  disclaimer = '',
  landscape = false,
}) => {
  // Points (72 pt = 1 inch)
  const pageW = landscape ? 841.89 : 595.28;
  const pageH = landscape ? 595.28 : 841.89;
  const marginX = 28;
  const marginTop = 28;
  const marginBottom = 60;
  const contentW = pageW - marginX * 2;

  // Allocate proportional column widths
  const rawWeights = columns.map((c) => Math.max(4, Number(c.width || c.header?.length || 10)));
  const totalWeight = rawWeights.reduce((a, b) => a + b, 0) || 1;
  const colWidths = rawWeights.map((w) => (w / totalWeight) * contentW);

  const fontSize = columns.length > 11 ? 6.2 : columns.length > 8 ? 6.8 : 7.8;
  const headerFontSize = columns.length > 11 ? 6.0 : columns.length > 8 ? 6.5 : 7.3;
  const rowH = 16;
  const headerH = 22;

  const pages = [];
  let cmds = [];
  let y = pageH - marginTop;

  const drawText = (x, baselineY, text, size = 8, bold = false, rgb = [0.06, 0.09, 0.16], align = 'left', maxWidth = 0) => {
    const safe = pdfEsc(text);
    const estWidth = pdfSafe(text).length * size * (bold ? 0.54 : 0.50);
    let drawX = x;
    if (align === 'right' && maxWidth > 0) drawX = x + maxWidth - estWidth;
    else if (align === 'center' && maxWidth > 0) drawX = x + (maxWidth - estWidth) / 2;
    cmds.push(
      `BT /${bold ? 'F2' : 'F1'} ${size.toFixed(1)} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${drawX.toFixed(2)} ${baselineY.toFixed(2)} Td (${safe}) Tj ET`
    );
  };

  const drawRect = (x, bottomY, w, h, fillRgb = null, strokeRgb = null, lineWidth = 0.4) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg ${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG ${lineWidth} w ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B`
      );
    } else if (fillRgb) {
      cmds.push(
        `${fillRgb[0].toFixed(3)} ${fillRgb[1].toFixed(3)} ${fillRgb[2].toFixed(3)} rg ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
      );
    } else if (strokeRgb) {
      cmds.push(
        `${strokeRgb[0].toFixed(3)} ${strokeRgb[1].toFixed(3)} ${strokeRgb[2].toFixed(3)} RG ${lineWidth} w ${x.toFixed(2)} ${bottomY.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
      );
    }
  };

  const drawLine = (x1, y1, x2, y2, rgb = [0.89, 0.91, 0.94], lw = 0.5) => {
    cmds.push(
      `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${lw} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  };

  const drawCravitiLogo = (lx, ly, size = 24) => {
    // Rounded emerald square approximation (solid box + inner crisp QR emblem)
    drawRect(lx, ly, size, size, [0.09, 0.64, 0.29]);
    const pad = size * 0.2;
    const cell = size * 0.24;
    drawRect(lx + pad, ly + size - pad - cell, cell, cell, null, [1, 1, 1], 1.1);
    drawRect(lx + size - pad - cell, ly + size - pad - cell, cell, cell, null, [1, 1, 1], 1.1);
    drawRect(lx + pad, ly + pad, cell, cell, null, [1, 1, 1], 1.1);
    drawRect(lx + size - pad - cell, ly + pad + cell * 0.45, cell * 0.55, cell * 0.55, [1, 1, 1]);
    drawRect(lx + size - pad - cell * 0.35, ly + pad, cell * 0.35, cell * 0.35, [1, 1, 1]);
  };

  const drawPageHeader = (isFirstPage) => {
    // Top emerald brand bar
    drawRect(0, pageH - 6, pageW, 6, [0.09, 0.64, 0.29]);
    y = pageH - marginTop;

    const logoSize = isFirstPage ? 24 : 16;
    drawCravitiLogo(marginX, y - logoSize, logoSize);

    const textX = marginX + logoSize + 9;
    drawText(textX, y - (isFirstPage ? 10 : 8), title, isFirstPage ? 13.5 : 10.5, true, [0.06, 0.09, 0.16]);
    drawText(
      textX,
      y - (isFirstPage ? 21 : 16),
      isFirstPage ? 'Craviti POS  |  GST & Tax Sales Reporting' : 'Craviti POS',
      isFirstPage ? 7.6 : 6.8,
      false,
      [0.39, 0.45, 0.55]
    );

    const rightTitle = restaurantName || '';
    if (rightTitle) {
      drawText(marginX, y - 10, rightTitle, isFirstPage ? 10.5 : 8.5, true, [0.06, 0.09, 0.16], 'right', contentW);
    }
    if (periodLabel) {
      drawText(marginX, y - (isFirstPage ? 20 : 17), `Period: ${periodLabel}`, 7.5, true, [0.09, 0.64, 0.29], 'right', contentW);
    }

    y -= logoSize + 8;

    // Structured Metadata Box on Page 1
    if (isFirstPage && Array.isArray(metadataLines) && metadataLines.length > 0) {
      const boxLineH = 10.2;
      const boxH = metadataLines.length * boxLineH + 10;
      drawRect(marginX, y - boxH, contentW, boxH, [0.97, 0.98, 0.99], [0.89, 0.91, 0.94], 0.5);
      metadataLines.forEach((line, idx) => {
        const lineY = y - 11 - idx * boxLineH;
        drawText(marginX + 8, lineY, pdfSafe(line).slice(0, landscape ? 140 : 96), 7.2, false, [0.20, 0.25, 0.33]);
      });
      y -= boxH + 8;
    } else if (isFirstPage && subtitle) {
      drawText(marginX, y - 4, subtitle, 7.6, false, [0.39, 0.45, 0.55]);
      y -= 13;
    }

    drawLine(marginX, y, pageW - marginX, y, [0.89, 0.91, 0.94], 0.7);
    y -= 8;
  };

  const drawTableHeader = () => {
    drawRect(marginX, y - headerH, contentW, headerH, [0.06, 0.09, 0.16]);
    let cx = marginX;
    columns.forEach((col, i) => {
      const w = colWidths[i];
      const maxChars = Math.max(4, Math.floor((w - 6) / (headerFontSize * 0.54)));
      const label = pdfSafe(col.header).slice(0, maxChars);
      const isRight = col.type === 'number' || col.type === 'integer';
      drawText(
        cx + 3,
        y - headerH + 7.5,
        label,
        headerFontSize,
        true,
        [1, 1, 1],
        isRight ? 'right' : 'left',
        w - 6
      );
      cx += w;
    });
    y -= headerH;
  };

  const startNewPage = (isFirst = false) => {
    if (cmds.length) pages.push(cmds);
    cmds = [];
    drawPageHeader(isFirst);
    drawTableHeader();
  };

  startNewPage(true);

  if (rows.length === 0) {
    drawRect(marginX, y - 28, contentW, 28, [0.97, 0.98, 0.99], [0.89, 0.91, 0.94]);
    drawText(marginX, y - 17, 'No records found for the selected filters.', 8.5, false, [0.39, 0.45, 0.55], 'center', contentW);
    y -= 28;
  } else {
    rows.forEach((row, rIdx) => {
      if (y - rowH < marginBottom + 24) {
        startNewPage(false);
      }
      const bg = rIdx % 2 === 1 ? [0.98, 0.99, 1.0] : [1, 1, 1];
      drawRect(marginX, y - rowH, contentW, rowH, bg, [0.91, 0.93, 0.96], 0.3);

      let cx = marginX;
      columns.forEach((col, i) => {
        const w = colWidths[i];
        const raw = Array.isArray(row) ? row[i] : row[col.key];
        const formatted = formatCellValue(raw, col);
        const maxChars = Math.max(4, Math.floor((w - 6) / (fontSize * 0.52)));
        const clipped = pdfSafe(formatted).length > maxChars
          ? pdfSafe(formatted).slice(0, Math.max(1, maxChars - 1)) + '.'
          : formatted;
        const isRight = col.type === 'number' || col.type === 'integer';
        drawText(
          cx + 3,
          y - rowH + 5.2,
          clipped,
          fontSize,
          false,
          [0.12, 0.16, 0.23],
          isRight ? 'right' : 'left',
          w - 6
        );
        cx += w;
      });
      y -= rowH;
    });
  }

  // Totals row
  if (totalsRow) {
    if (y - (rowH + 4) < marginBottom + 16) {
      startNewPage(false);
    }
    const th = rowH + 3;
    drawRect(marginX, y - th, contentW, th, [0.94, 0.96, 0.98], [0.06, 0.09, 0.16], 0.6);
    let cx = marginX;
    columns.forEach((col, i) => {
      const w = colWidths[i];
      const raw = Array.isArray(totalsRow) ? totalsRow[i] : totalsRow[col.key];
      const isRight = (col.type === 'number' || col.type === 'integer') && raw !== '' && raw !== null && raw !== undefined;
      const formatted = isRight ? formatCellValue(raw, col) : String(raw ?? '');
      const maxChars = Math.max(4, Math.floor((w - 6) / (fontSize * 0.55)));
      drawText(
        cx + 3,
        y - th + 6.2,
        pdfSafe(formatted).slice(0, maxChars),
        fontSize,
        true,
        [0.06, 0.09, 0.16],
        isRight ? 'right' : 'left',
        w - 6
      );
      cx += w;
    });
    y -= th;
  }

  if (cmds.length) pages.push(cmds);

  // Append disclaimer, page number, "Generated by Craviti POS" & copyright to every page footer
  const totalPages = pages.length;
  const maxDisclaimerChars = landscape ? 142 : 98;
  const disclaimerLines = disclaimer ? wrapText(disclaimer, maxDisclaimerChars).slice(0, 3) : [];
  const copyrightYear = new Date().getFullYear();

  pages.forEach((pageCmds, pIdx) => {
    const fLineY = marginBottom - 6;
    pageCmds.push(
      `0.89 0.91 0.94 RG 0.5 w ${marginX} ${fLineY.toFixed(2)} m ${(pageW - marginX).toFixed(2)} ${fLineY.toFixed(2)} l S`
    );
    disclaimerLines.forEach((line, lIdx) => {
      const ly = fLineY - 9.5 - lIdx * 8.2;
      pageCmds.push(
        `BT /F1 6.2 Tf 0.39 0.45 0.55 rg ${marginX} ${ly.toFixed(2)} Td (${pdfEsc(line)}) Tj ET`
      );
    });
    const footerMetaY = fLineY - 37;
    pageCmds.push(
      `BT /F2 6.5 Tf 0.20 0.25 0.33 rg ${marginX} ${footerMetaY.toFixed(2)} Td (Generated by Craviti POS  |  (c) ${copyrightYear} Craviti Technologies Private Limited) Tj ET`
    );
    const pgLabel = `Page ${pIdx + 1} of ${totalPages}`;
    const estW = pgLabel.length * 6.5 * 0.54;
    pageCmds.push(
      `BT /F2 6.6 Tf 0.20 0.25 0.33 rg ${(pageW - marginX - estW).toFixed(2)} ${footerMetaY.toFixed(2)} Td (${pdfEsc(pgLabel)}) Tj ET`
    );
  });

  // Assemble PDF objects with exact byte offsets
  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  const pageIds = [];
  for (const pageCmds of pages) {
    const stream = pageCmds.join('\n');
    const streamLen = Buffer.byteLength(stream, 'utf8');
    const contentId = addObj(`<< /Length ${streamLen} >>\nstream\n${stream}\nendstream`);
    const pId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = [];
  let offset = 0;
  const pushBuf = (buf) => {
    chunks.push(buf);
    offset += buf.length;
  };
  const pushStr = (s) => pushBuf(Buffer.from(s, 'utf8'));

  // Standard PDF 1.4 header with 4-byte binary marker
  pushBuf(Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets = [0];
  for (let i = 0; i < objects.length; i += 1) {
    offsets.push(offset);
    pushStr(`${i + 1} 0 obj\n${objects[i]}\nendobj\n`);
  }

  const xrefOffset = offset;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i += 1) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return Buffer.concat(chunks);
};
