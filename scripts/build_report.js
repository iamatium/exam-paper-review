// 用法: node build_report.js data.json out.docx
const fs = require('fs');
const d = require('docx');
const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const NAVY = '1F3A5F', TINT = 'E8EEF5', LINE = 'C9D3E0', W = 9638;
const COLOR = { '必改': 'B03A2E', '建议': 'B9770E', '通过': '2E7D4F' };
const font = e => ({ ascii: 'Times New Roman', hAnsi: 'Times New Roman', eastAsia: e });
const BODY = font('宋体'), HEAD = font('微软雅黑');
// $…$ 内为物理量（斜体；v 用 Book Antiqua），_{…} 下标，^{…} 上标
function T(text, o = {}) {
  const str = String(text).replace(/(\d) (?=(m|cm|mm|s|kg|N|V|A|J|Ω|Hz|分)(?![A-Za-z]))/g, '$1\u00A0');
  const runs = []; let italic = false, script = null;
  for (const tok of str.split(/(\$|_\{|\^\{|\})/)) {
    if (tok === '$') italic = !italic;
    else if (tok === '_{') script = 'subScript';
    else if (tok === '^{') script = 'superScript';
    else if (tok === '}' && script) script = null;
    else if (tok) for (const part of italic ? tok.split(/(v)/) : [tok]) {
      if (!part) continue;
      const r = { text: part, ...o };
      if (script) r[script] = true;
      if (italic) {
        r.italics = true;
        const f = part === 'v' ? 'Book Antiqua' : 'Times New Roman';
        r.font = { ascii: f, hAnsi: f, cs: f, eastAsia: o.font?.eastAsia || '宋体', hint: 'default' };
      }
      runs.push(new d.TextRun(r));
    }
  }
  return runs;
}
const P = (text, o = {}, r = {}) => new d.Paragraph({ children: T(text, r), ...o });
const thin = { style: d.BorderStyle.SINGLE, size: 4, color: LINE };
const none = { style: d.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const cell = (children, width, o = {}) => new d.TableCell({
  children, width: { size: width, type: d.WidthType.DXA },
  margins: { top: 70, bottom: 70, left: 110, right: 110 },
  shading: o.fill ? { fill: o.fill, type: d.ShadingType.CLEAR, color: 'auto' } : undefined,
  borders: o.borders
});
function table(header, rows, ratios, keep = false) {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const widths = ratios.map(x => Math.floor(W * x / sum));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  const row = (vals, head, next) => new d.TableRow({ tableHeader: head, cantSplit: true,
    children: vals.map((v, i) => cell([P(v, { style: 'cell', keepNext: next },
      head ? { bold: true, color: NAVY, font: HEAD } : COLOR[v] ? { bold: true, color: COLOR[v], font: HEAD } : {})],
      widths[i], { fill: head ? TINT : undefined })) });
  return new d.Table({ columnWidths: widths, width: { size: W, type: d.WidthType.DXA },
    borders: { top: thin, bottom: thin, left: thin, right: thin, insideHorizontal: thin, insideVertical: thin },
    rows: [row(header, true, true), ...rows.map((r, k) => row(r, false, keep && (rows.length <= 6) && (k < rows.length - 1 || keep === 'all')))] });
}
const h1 = t => new d.Paragraph({ children: T(t), heading: d.HeadingLevel.HEADING_1 });
const gap = () => new d.Paragraph({ spacing: { before: 0, after: 80, line: 200 }, children: [] });
function box(label, text) {
  const bar = { style: d.BorderStyle.SINGLE, size: 24, color: NAVY };
  return new d.Table({ columnWidths: [W], width: { size: W, type: d.WidthType.DXA },
    rows: [new d.TableRow({ cantSplit: true, children: [cell(
      [P(label, { style: 'cell', keepNext: true }, { bold: true, color: NAVY, font: HEAD }),
       ...String(text).split('\n').map(x => P(x, { style: 'cell' }))],
      W, { fill: 'F4F6F9', borders: { left: bar, top: none, bottom: none, right: none } })] })] });
}

const out = [
  new d.Paragraph({ style: 'title', alignment: d.AlignmentType.CENTER, children: T(data.title) }),
  ...(data.subtitle ? [new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 80 }, children: T(data.subtitle, { color: NAVY, size: 26, font: HEAD }) })] : []),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 240 }, border: { bottom: { style: d.BorderStyle.SINGLE, size: 12, color: NAVY, space: 8 } },
    children: T(data.meta || '', { color: '666666', size: 19 }) }),
  h1('总体评价'), ...(data.overall || []).map(t => P(t))
];
if (data.priority?.length) out.push(h1('修改优先级'),
  table(['级别', '题号', '问题', '处理'], data.priority.map(x => [x.level, x.no, x.issue, x.action]), [9, 9, 41, 41]));
out.push(h1('逐题意见'));
for (const q of data.questions || []) {
  out.push(new d.Paragraph({ heading: d.HeadingLevel.HEADING_2, children: [
    ...T(`第 ${q.no} 题　`),
    ...T(` ${q.level} `, { color: 'FFFFFF', size: 18, shading: { fill: COLOR[q.level] || NAVY, type: d.ShadingType.CLEAR, color: 'auto' } })] }));
  if (q.check) out.push(P(q.check, { keepNext: !!q.items?.length }));
  if (q.items?.length) out.push(table(['问题', '依据', '修改建议'], q.items.map(i => [i.issue, i.basis, i.fix]), [30, 30, 40], q.rewrite ? 'all' : true));
  if (q.rewrite) out.push(new d.Paragraph({ keepNext: true, spacing: { after: 80, line: 200 }, children: [] }), box('建议改写', q.rewrite));
}
for (const s of data.sections || []) {
  out.push(h1(s.heading), ...(s.paragraphs || []).map(t => P(t)));
  if (s.table) out.push(table(s.table.header, s.table.rows, s.table.widths));
}

const heading = (size, before, after) => ({ run: { font: HEAD, size, bold: true, color: NAVY },
  paragraph: { spacing: { before, after }, keepNext: true } });
const footer = () => new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.CENTER,
  children: [new d.TextRun({ children: [d.PageNumber.CURRENT, ' / ', d.PageNumber.TOTAL_PAGES], size: 18, color: '888888' })] })] });
const doc = new d.Document({
  styles: {
    default: { document: { run: { font: BODY, size: 21 }, paragraph: { spacing: { after: 100, line: 300 } } },
      heading1: heading(28, 320, 160), heading2: heading(24, 240, 100) },
    paragraphStyles: [
      { id: 'title', name: 'Title', run: { font: HEAD, size: 40, bold: true, color: NAVY }, paragraph: { spacing: { after: 80 } } },
      { id: 'cell', name: 'Cell', basedOn: 'Normal', run: { size: 19 }, paragraph: { spacing: { after: 0, line: 260 } } }]
  },
  sections: [{
    properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    headers: { first: new d.Header({ children: [new d.Paragraph('')] }), default: new d.Header({ children: [P(data.title, { alignment: d.AlignmentType.RIGHT }, { size: 16, color: '888888' })] }) },
    footers: { first: footer(), default: footer() },
    children: out
  }]
});
d.Packer.toBuffer(doc).then(b => fs.writeFileSync(process.argv[3], b));
