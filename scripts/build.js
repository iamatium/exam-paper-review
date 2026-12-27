const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const d = require('docx');
const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const OUT = process.argv[3];
const NAVY = '1F3A5F', TINT = 'E8EEF5', LINE = 'C9D3E0', W = 8730; // A4 宽 - 左右各 2.8 cm
const COLOR = { '必改': 'B03A2E', '建议': 'B9770E', '通过': '2E7D4F' };
const font = e => ({ ascii: 'Times New Roman', hAnsi: 'Times New Roman', cs: 'Times New Roman', eastAsia: e });
const BODY = font('宋体'), HEAD = font('微软雅黑');
const formulas = [];
const none = { style: d.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const thin = { style: d.BorderStyle.SINGLE, size: 4, color: LINE };

// $…$ 为公式，记入占位符，生成后替换为 Word 原生公式；_{…} ^{…} 为公式外的上下标
// 可选（--latex-img）：分式、根式用 XeLaTeX 编译为图片插入；基线由 post.py 校正
const os = require('os');
// 默认只依赖 Node.js（docx 包）与 Python 3（标准库）；加 --latex-img 时才需要 XeLaTeX 与 pdftocairo
const LATEX_IMG = process.argv.includes('--latex-img');
try { require.resolve('docx'); } catch (e) { console.error('缺少依赖：请先运行 npm install docx'); process.exit(1); }
try { execFileSync('python3', ['--version'], { stdio: 'ignore' }); } catch (e) { console.error('缺少依赖：需要 Python 3（无需额外包）'); process.exit(1); }
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'eq-'));
const eqCache = new Map();
function latexImage(tex, o) {
  if (!eqCache.has(tex)) {
    const name = `f${eqCache.size}`;
    const body = tex.replace(/[\u4e00-\u9fff]+/gu, t => `\\text{\\zh ${t}}`);
    fs.writeFileSync(path.join(TMP, name + '.tex'), String.raw`\documentclass[10pt,border=1pt]{standalone}
\usepackage{amsmath}\usepackage{txfonts}\usepackage[no-math]{fontspec}
\newfontfamily\zh{Noto Serif CJK SC}
\DeclareSymbolFont{antiqua}{OT1}{pxr}{m}{it}
\DeclareMathSymbol{v}{\mathalpha}{antiqua}{118}
\newsavebox\eq
\begin{document}
\sbox\eq{$\displaystyle ` + body + String.raw`$}\typeout{DEPTH \the\dp\eq}\usebox\eq
\end{document}`);
    execFileSync('xelatex', ['-interaction=nonstopmode', '-halt-on-error', name + '.tex'], { cwd: TMP, stdio: 'ignore' });
    execFileSync('pdftocairo', ['-png', '-r', '600', '-transp', '-singlefile', name + '.pdf', name], { cwd: TMP });
    const png = fs.readFileSync(path.join(TMP, name + '.png'));
    const depth = parseFloat(fs.readFileSync(path.join(TMP, name + '.log'), 'utf8').match(/DEPTH ([\d.]+)pt/)[1]);
    eqCache.set(tex, { png, w: png.readUInt32BE(16) * 72 / 600, h: png.readUInt32BE(20) * 72 / 600, depth: depth + 1 });
  }
  const eq = eqCache.get(tex);
  const lower = Math.round(eq.depth * 2); // 半磅数，供 post.py 校正基线
  return [new d.ImageRun({ type: 'png', data: eq.png,
    transformation: { width: eq.w * 96 / 72, height: eq.h * 96 / 72 },
    altText: { name: `eq:${lower}`, title: 'LaTeX', description: tex } })];
}
// 只含单个字母（可带一个角标）或单个希腊字母的公式，改为普通字符：斜体，v 用 Book Antiqua，角标正体/斜体
function plainFormula(tex, o) {
  const TNR = { ascii: 'Times New Roman', hAnsi: 'Times New Roman', cs: 'Times New Roman', eastAsia: '宋体' };
  const BA = { ascii: 'Book Antiqua', hAnsi: 'Book Antiqua', cs: 'Book Antiqua', eastAsia: '宋体' };
  const GREEK = { '\\theta': 'θ', '\\lambda': 'λ', '\\pi': 'π', '\\Delta': 'Δ', '\\omega': 'ω', '\\mu': 'μ' };
  const g = GREEK[tex] || (/^[θλπΔωμ]$/.test(tex) ? tex : null);
  if (g) return [new d.TextRun({ ...o, text: g, italics: !/^[πΔ]$/.test(g), font: TNR })];
  const base = (ch, sub) => {
    const pos = sub ? { subScript: true } : {};
    return [new d.TextRun({ ...o, text: ch, italics: true, font: ch === 'v' ? BA : TNR })];
  };
  let mt;
  if ((mt = tex.match(/^([A-Za-z])$/))) return base(mt[1]);
  if ((mt = tex.match(/^([A-Za-z])_\{\\(?:mathrm|text)\{([^{}]+)\}\}$/)) || (mt = tex.match(/^([A-Za-z])_\{([^{}]+)\}$/)) || (mt = tex.match(/^([A-Za-z])_([A-Za-z0-9])$/))) {
    const sub = mt[2], upright = /^[0-9\u4e00-\u9fff]+$/u.test(sub) || /\\(mathrm|text)/.test(tex);
    return [...base(mt[1]),
      new d.TextRun({ ...o, text: sub, subScript: true, italics: !upright, font: TNR })];
  }
  if ((mt = tex.match(/^([A-Za-z])\^\{?([0-9])\}?$/))) return [...base(mt[1]),
    new d.TextRun({ ...o, text: mt[2], superScript: true, font: TNR })];
  return null;
}
function T(text, o = {}) {
  const runs = []; let script = null;
  for (const seg of String(text).split(/(\$[^$]+\$)/)) {
    if (/^\$[^$]+\$$/.test(seg)) {
      const tex = seg.slice(1, -1);
      const plain = plainFormula(tex, o);
      if (plain) runs.push(...plain);
      else if (LATEX_IMG && /\\(d?frac|sqrt)/.test(tex)) runs.push(...latexImage(tex, o));
      else {
        formulas.push(tex);
        runs.push(new d.TextRun({ ...o, text: `⟦M${formulas.length - 1}⟧` }));
      }
      continue;
    }
    const str = seg.replace(/(\d) (?=(m|cm|mm|s|kg|N|V|A|J|Ω|Hz|分)(?![A-Za-z]))/g, '$1\u00A0');
    for (const tok of str.split(/(_\{|\^\{|\})/)) {
      if (tok === '_{') script = 'subScript';
      else if (tok === '^{') script = 'superScript';
      else if (tok === '}' && script) script = null;
      else if (tok) runs.push(new d.TextRun({ text: tok, ...o, ...(script ? { [script]: true } : {}) }));
    }
  }
  return runs;
}
const P = (text, o = {}, r = {}) => new d.Paragraph({ children: T(text, r), ...o });
const cell = (children, width, o = {}) => new d.TableCell({
  children, width: { size: width, type: d.WidthType.DXA },
  margins: { top: 70, bottom: 70, left: 110, right: 110 },
  shading: o.fill ? { fill: o.fill, type: d.ShadingType.CLEAR, color: 'auto' } : undefined,
  borders: o.borders, verticalAlign: d.VerticalAlign.CENTER
});
function table(header, rows, ratios, centerAll = false) {
  const sum = ratios.reduce((a, b) => a + b, 0);
  const widths = ratios.map(x => Math.floor(W * x / sum));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  // 表头、“题号”“级别”两列及等级标签水平居中
  const centerCols = centerAll ? header.map((_, i) => i) : header.map((h, i) => /题号|级别/.test(h) ? i : -1).filter(i => i >= 0);
  const row = (vals, head) => new d.TableRow({ tableHeader: head, cantSplit: true, children: vals.map((v, i) => {
    const center = head || centerCols.includes(i) || v in COLOR;
    return cell([P(v, { style: 'cell', alignment: center ? d.AlignmentType.CENTER : d.AlignmentType.LEFT },
      head ? { bold: true, color: NAVY, font: HEAD } : COLOR[v] ? { bold: true, color: COLOR[v], font: HEAD } : {})],
      widths[i], { fill: head ? TINT : undefined });
  }) });
  return new d.Table({ columnWidths: widths, width: { size: W, type: d.WidthType.DXA },
    borders: { top: thin, bottom: thin, left: thin, right: thin, insideHorizontal: thin, insideVertical: thin },
    rows: [row(header, true), ...rows.map(r => row(r, false))] });
}
const h1 = t => new d.Paragraph({ children: T(t), heading: d.HeadingLevel.HEADING_1 });
function box(label, text) {
  const bar = { style: d.BorderStyle.SINGLE, size: 24, color: NAVY };
  return new d.Table({ columnWidths: [W], width: { size: W, type: d.WidthType.DXA },
    rows: [new d.TableRow({ cantSplit: true, children: [cell(
      [P(label, { style: 'cell', keepNext: true }, { bold: true, color: NAVY, font: HEAD }),
       ...String(text).split('\n').map(x => P(x, { style: 'cell', indent: { firstLine: 380 } }))],
      W, { fill: 'F4F6F9', borders: { left: bar, top: none, bottom: none, right: none } })] })] });
}
// 题号 + 状态标签：标签为带底色的单元格，文字水平、垂直居中
function qHead(q) {
  const widths = [1150, 680, W - 1830], nb = { top: none, bottom: none, left: none, right: none };
  const c = (p, width, fill) => new d.TableCell({ children: [p], width: { size: width, type: d.WidthType.DXA },
    borders: nb, verticalAlign: d.VerticalAlign.CENTER, margins: { top: 0, bottom: 0, left: 0, right: 0 },
    shading: fill ? { fill, type: d.ShadingType.CLEAR, color: 'auto' } : undefined });
  const flat = { spacing: { before: 0, after: 0, line: 240, lineRule: 'auto' }, keepNext: true };
  return [new d.Paragraph({ keepNext: true, spacing: { before: 120, after: 0, line: 200, lineRule: 'auto' }, children: [] }),
    new d.Table({ columnWidths: widths, width: { size: W, type: d.WidthType.DXA },
      borders: { ...nb, insideHorizontal: none, insideVertical: none },
      rows: [new d.TableRow({ cantSplit: true, children: [
        c(new d.Paragraph({ ...flat, heading: d.HeadingLevel.HEADING_2, children: T(`第 ${q.no} 题`) }), widths[0]),
        c(new d.Paragraph({ ...flat, alignment: d.AlignmentType.CENTER,
          children: [new d.TextRun({ text: q.level, color: 'FFFFFF', bold: true, size: 18, font: font('黑体') })] }), widths[1], COLOR[q.level] || NAVY),
        c(new d.Paragraph({ ...flat, children: [] }), widths[2])] })] }),
    new d.Paragraph({ keepNext: true, spacing: { after: 0, line: 120, lineRule: 'auto' }, children: [] })];
}
const BODY_P = { indent: { firstLine: 420 } };
const out = [
  new d.Paragraph({ style: 'title', alignment: d.AlignmentType.CENTER, children: T(data.title) }),
  ...(data.subtitle ? [new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 80 },
    children: T(data.subtitle, { color: NAVY, size: 26, font: HEAD }) })] : []),
  new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { after: 240 },
    border: { bottom: { style: d.BorderStyle.SINGLE, size: 12, color: NAVY, space: 8 } },
    children: T(data.meta || '', { color: '666666', size: 19 }) }),
  h1('总体评价'), ...(data.overall || []).map(t => P(t, BODY_P))
];
if (data.priority?.length) out.push(h1('修改优先级'),
  table(['级别', '题号', '问题', '处理'], data.priority.map(x => [x.level, x.no, x.issue, x.action]), [9, 9, 41, 41]));
out.push(h1('逐题意见'));
for (const q of data.questions || []) {
  out.push(...qHead(q));
  if (q.check) out.push(P(q.check, { ...BODY_P, keepNext: !!q.items?.length }));
  if (q.derivation?.length) out.push(...q.derivation.map(f => new d.Paragraph({
    alignment: d.AlignmentType.CENTER, keepNext: true, spacing: { after: 80 }, children: T(`$${f}$`) })));
  if (q.items?.length) out.push(table(['问题', '依据', '修改建议'], q.items.map(i => [i.issue, i.basis, i.fix]), [30, 30, 40]));
  if (q.rewrite) out.push(new d.Paragraph({ keepNext: true, spacing: { after: 80, line: 200, lineRule: 'auto' }, children: [] }), box('建议改写', q.rewrite));
}
for (const s of data.sections || []) {
  out.push(h1(s.heading), ...(s.paragraphs || []).map(t => P(t, BODY_P)));
  if (s.table) out.push(table(s.table.header, s.table.rows, s.table.widths, !!s.table.centerAll));
}
const heading = (size, before, after) => ({ run: { font: HEAD, size, bold: true, color: NAVY },
  paragraph: { spacing: { before, after }, keepNext: true } });
const footer = new d.Footer({ children: [new d.Paragraph({ alignment: d.AlignmentType.CENTER,
  children: [new d.TextRun({ children: [d.PageNumber.CURRENT, ' / ', d.PageNumber.TOTAL_PAGES], size: 18, color: '888888' })] })] });
const doc = new d.Document({
  styles: {
    default: { document: { run: { font: BODY, size: 21 },
      paragraph: { alignment: d.AlignmentType.JUSTIFIED, spacing: { after: 100, line: 300, lineRule: 'auto' } } },
    heading1: heading(28, 320, 160), heading2: heading(24, 240, 100) },
    paragraphStyles: [
      { id: 'title', name: 'Title', run: { font: HEAD, size: 40, bold: true, color: NAVY }, paragraph: { spacing: { after: 80 } } },
      { id: 'cell', name: 'Cell', basedOn: 'Normal', run: { size: 21 },
        paragraph: { alignment: d.AlignmentType.LEFT, spacing: { after: 0, line: 260, lineRule: 'auto' } } }],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 },
      margin: { top: 1417, bottom: 1417, left: 1588, right: 1588, header: 709, footer: 709 } } },
    footers: { default: footer },
    children: out
  }]
});
d.Packer.toBuffer(doc).then(b => {
  const tmp = path.join(__dirname, 'raw.docx');
  const raw = path.join(TMP, 'raw.docx');
  fs.writeFileSync(raw, b);
  fs.writeFileSync(path.join(TMP, 'formulas.json'), JSON.stringify(formulas));
  execFileSync('python3', [path.join(__dirname, 'post.py'), raw, path.join(TMP, 'formulas.json'), OUT], { stdio: 'inherit' });
  fs.rmSync(TMP, { recursive: true, force: true });
});
