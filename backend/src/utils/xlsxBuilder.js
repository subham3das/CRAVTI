import { ZipArchive } from 'archiver';
import { Writable } from 'stream';

/**
 * Zero-dependency genuine OOXML (.xlsx) workbook builder using already-installed `archiver`.
 * Produces styled Excel spreadsheets compatible with Microsoft Excel, Google Sheets, and LibreOffice.
 */

const xmlEscape = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

const colIndexToLetter = (idx) => {
  let n = idx + 1;
  let s = '';
  while (n > 0) {
    const mod = (n - 1) % 26;
    s = String.fromCharCode(65 + mod) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

const safeSheetName = (name = 'Report') =>
  String(name || 'Report')
    .replace(/[\\/*?:[\]]/g, ' ')
    .trim()
    .slice(0, 31) || 'Report';

// Style indexes defined in xl/styles.xml below:
// 0 = normal text
// 1 = bold title
// 2 = muted subtitle / disclaimer
// 3 = table header (white bold on slate-900 #0F172A)
// 4 = normal number (0.00)
// 5 = bold total text (slate-100 fill)
// 6 = bold total number (0.00, slate-100 fill)
// 7 = normal integer (0)
// 8 = bold total integer (0, slate-100 fill)
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0.00"/>
    <numFmt numFmtId="165" formatCode="#,##0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="14"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><i/><sz val="9"/><name val="Calibri"/><color rgb="FF64748B"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0F172A"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="medium"><color rgb="FF0F172A"/></top>
      <bottom style="medium"><color rgb="FF0F172A"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="9">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="2" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="4" fillId="3" borderId="2" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

const renderCell = (colIdx, rowNum, value, styleId = 0, type = 'auto') => {
  const ref = `${colIndexToLetter(colIdx)}${rowNum}`;
  if (value === null || value === undefined || value === '') {
    return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t></t></is></c>`;
  }
  const isNum = type === 'number' || type === 'integer' || (type === 'auto' && typeof value === 'number' && Number.isFinite(value));
  if (isNum) {
    const n = Number(value);
    return `<c r="${ref}" s="${styleId}" t="n"><v>${Number.isFinite(n) ? n : 0}</v></c>`;
  }
  return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
};

const buildWorksheetXml = ({
  title,
  subtitle,
  metadataLines = [],
  columns = [],
  rows = [],
  totalsRow = null,
  disclaimer = '',
}) => {
  const colCount = Math.max(1, columns.length);
  const lastColLetter = colIndexToLetter(colCount - 1);

  const colWidths = columns.map((col, idx) => {
    let maxLen = String(col.header || '').length + 4;
    for (const r of rows.slice(0, 200)) {
      const val = Array.isArray(r) ? r[idx] : r[col.key];
      const len = String(val ?? '').length + 3;
      if (len > maxLen) maxLen = len;
    }
    const width = col.width || Math.min(42, Math.max(12, maxLen));
    return `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`;
  });

  const merges = [];
  const rowXmls = [];
  let rowNum = 1;

  // Title row
  if (title) {
    rowXmls.push(`<row r="${rowNum}" ht="24" customHeight="1">${renderCell(0, rowNum, title, 1, 'string')}</row>`);
    if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
    rowNum += 1;
  }

  // Subtitle row (restaurant, period, filters)
  if (subtitle) {
    rowXmls.push(`<row r="${rowNum}" ht="18" customHeight="1">${renderCell(0, rowNum, subtitle, 2, 'string')}</row>`);
    if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
    rowNum += 1;
  }

  // Structured Report Metadata rows (Restaurant, GSTIN, Address, Period, Generated On/By, Version)
  if (Array.isArray(metadataLines) && metadataLines.length > 0) {
    for (const mLine of metadataLines) {
      rowXmls.push(`<row r="${rowNum}" ht="16" customHeight="1">${renderCell(0, rowNum, mLine, 2, 'string')}</row>`);
      if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
      rowNum += 1;
    }
  }

  // Spacer row
  rowNum += 1;

  // Frozen header row
  const headerRowNum = rowNum;
  const headerCells = columns.map((col, idx) => renderCell(idx, rowNum, col.header, 3, 'string')).join('');
  rowXmls.push(`<row r="${rowNum}" ht="24" customHeight="1">${headerCells}</row>`);
  rowNum += 1;

  // Data rows
  for (const row of rows) {
    const cells = columns
      .map((col, idx) => {
        const val = Array.isArray(row) ? row[idx] : row[col.key];
        const fmt = col.type || 'auto';
        const styleId = fmt === 'integer' ? 7 : fmt === 'number' ? 4 : typeof val === 'number' ? 4 : 0;
        return renderCell(idx, rowNum, val, styleId, fmt);
      })
      .join('');
    rowXmls.push(`<row r="${rowNum}" ht="19" customHeight="1">${cells}</row>`);
    rowNum += 1;
  }

  // Totals row
  if (totalsRow) {
    const totalCells = columns
      .map((col, idx) => {
        const val = Array.isArray(totalsRow) ? totalsRow[idx] : totalsRow[col.key];
        const fmt = col.type || 'auto';
        const isNum = val !== '' && val !== null && val !== undefined && typeof val === 'number';
        const styleId = isNum ? (fmt === 'integer' ? 8 : 6) : 5;
        return renderCell(idx, rowNum, val ?? '', styleId, isNum ? fmt : 'string');
      })
      .join('');
    rowXmls.push(`<row r="${rowNum}" ht="22" customHeight="1">${totalCells}</row>`);
    rowNum += 1;
  }

  // Disclaimer footer
  if (disclaimer) {
    rowNum += 1;
    rowXmls.push(`<row r="${rowNum}" ht="34" customHeight="1">${renderCell(0, rowNum, disclaimer, 2, 'string')}</row>`);
    if (colCount > 1) merges.push(`A${rowNum}:${lastColLetter}${rowNum}`);
  }

  const mergeXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="${headerRowNum}" topLeftCell="A${headerRowNum + 1}" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colWidths.join('')}</cols>
  <sheetData>${rowXmls.join('')}</sheetData>
  ${mergeXml}
</worksheet>`;
};

/**
 * Generates a Buffer containing a valid .xlsx Excel workbook with one or more sheets.
 */
export const buildXlsxBuffer = async (sheets = []) => {
  const safeSheets = (sheets.length ? sheets : [{ name: 'Report', columns: [], rows: [] }]).map((s, idx) => ({
    ...s,
    name: safeSheetName(s.name || `Sheet${idx + 1}`),
  }));

  const contentTypesOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookSheetsXml = safeSheets
    .map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml}</sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('')}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return new Promise((resolve, reject) => {
    const chunks = [];
    const output = new Writable({
      write(chunk, _enc, cb) {
        chunks.push(chunk);
        cb();
      },
    });

    const archive = new ZipArchive({ zlib: { level: 6 } });
    output.on('finish', () => resolve(Buffer.concat(chunks)));
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.append(contentTypesXml, { name: '[Content_Types].xml' });
    archive.append(rootRelsXml, { name: '_rels/.rels' });
    archive.append(workbookXml, { name: 'xl/workbook.xml' });
    archive.append(workbookRelsXml, { name: 'xl/_rels/workbook.xml.rels' });
    archive.append(STYLES_XML, { name: 'xl/styles.xml' });

    safeSheets.forEach((sheet, i) => {
      archive.append(buildWorksheetXml(sheet), { name: `xl/worksheets/sheet${i + 1}.xml` });
    });

    archive.finalize();
  });
};

export const buildCsvBuffer = ({
  title,
  subtitle,
  metadataLines = [],
  columns = [],
  rows = [],
  totalsRow = null,
  disclaimer = '',
}) => {
  const esc = (val) => {
    if (val === null || val === undefined) return '';
    const str = String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [];
  if (title) lines.push(esc(title));
  if (subtitle) lines.push(esc(subtitle));
  if (Array.isArray(metadataLines) && metadataLines.length > 0) {
    for (const mLine of metadataLines) {
      lines.push(esc(mLine));
    }
  }
  if (title || subtitle || (metadataLines && metadataLines.length > 0)) lines.push('');
  lines.push(columns.map((c) => esc(c.header)).join(','));

  for (const row of rows) {
    lines.push(
      columns
        .map((c, idx) => {
          const v = Array.isArray(row) ? row[idx] : row[c.key];
          return esc(v);
        })
        .join(',')
    );
  }

  if (totalsRow) {
    lines.push(
      columns
        .map((c, idx) => {
          const v = Array.isArray(totalsRow) ? totalsRow[idx] : totalsRow[c.key];
          return esc(v);
        })
        .join(',')
    );
  }

  if (disclaimer) {
    lines.push('');
    lines.push(esc(disclaimer));
  }

  // UTF-8 BOM ensures Excel opens Unicode/INR characters cleanly
  return Buffer.from('\uFEFF' + lines.join('\r\n'), 'utf8');
};
