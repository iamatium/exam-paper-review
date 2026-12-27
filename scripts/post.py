"""把占位符 ⟦Mn⟧ 替换为 Word 原生公式（OMML，可在 MathType、AxMath 中编辑）。
公式由 pandoc 从 LaTeX 转换；字母斜体（v 用 Book Antiqua），数字、括号、说明性文字正体。"""
import sys, re, json, copy, zipfile, subprocess, tempfile, os
from lxml import etree

M = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
XML = 'http://www.w3.org/XML/1998/namespace'
m = lambda t: f'{{{M}}}{t}'
w = lambda t: f'{{{W}}}{t}'

def to_omml(formulas):
    with tempfile.TemporaryDirectory() as tmp:
        md, dx = os.path.join(tmp, 'f.md'), os.path.join(tmp, 'f.docx')
        open(md, 'w', encoding='utf8').write('\n\n'.join(f'${f}$' for f in formulas))
        subprocess.run(['pandoc', md, '-o', dx], check=True)
        root = etree.fromstring(zipfile.ZipFile(dx).read('word/document.xml'))
    oms = root.findall('.//' + m('oMath'))
    if len(oms) != len(formulas):
        sys.exit(f'公式转换数量不符：应为 {len(formulas)}，实得 {len(oms)}')
    return oms

def classify(ch, nor):
    if nor or re.match(r'[\u4e00-\u9fff]', ch) or ch == ' ': return 'text'
    if ch == 'v': return 'v'
    if ch in 'πΔ': return 'up'
    if ch.isalpha(): return 'it'
    if ch.isdigit() or ch in '().,[]|': return 'up'
    return 'op'

def make_run(text, kind, sz):
    r = etree.Element(m('r'))
    mpr = etree.SubElement(r, m('rPr'))
    if kind == 'text': etree.SubElement(mpr, m('nor'))
    elif kind in ('up', 'op'): etree.SubElement(mpr, m('sty')).set(m('val'), 'p')
    wpr = etree.SubElement(r, w('rPr'))
    f = etree.SubElement(wpr, w('rFonts'))
    name = 'Cambria Math' if kind == 'op' else 'Book Antiqua' if kind == 'v' else 'Times New Roman'
    for a in ('ascii', 'hAnsi', 'cs'): f.set(w(a), name)
    f.set(w('eastAsia'), '宋体')
    if kind in ('it', 'v'): etree.SubElement(wpr, w('i'))
    if sz is not None: wpr.append(copy.deepcopy(sz))
    t = etree.SubElement(r, m('t')); t.text = text
    t.set(f'{{{XML}}}space', 'preserve')
    return r

def restyle(om, sz):
    for r in list(om.iter(m('r'))):
        t = r.find(m('t')); text = t.text or ''
        mpr = r.find(m('rPr'))
        nor = mpr is not None and mpr.find(m('nor')) is not None
        groups = []
        for ch in text:
            k = classify(ch, nor)
            if groups and groups[-1][0] == k: groups[-1][1] += ch
            else: groups.append([k, ch])
        parent = r.getparent(); idx = parent.index(r); parent.remove(r)
        for n, (k, s) in enumerate(groups):
            parent.insert(idx + n, make_run(s, k, sz))
    for sep in list(om.iter(m('sepChr'))):   # 去掉 pandoc 生成的分隔符设置，避免版本差异
        sep.getparent().remove(sep)
    return om

def main(src, fjson, out):
    formulas = json.load(open(fjson, encoding='utf8'))
    oms = to_omml(formulas) if formulas else []
    zin = zipfile.ZipFile(src); parts = {n: zin.read(n) for n in zin.namelist()}; zin.close()
    root = etree.fromstring(parts['word/document.xml'])
    for t in list(root.iter(w('t'))):
        hit = re.fullmatch(r'⟦M(\d+)⟧', t.text or '')
        if not hit: continue
        run = t.getparent()
        rpr = run.find(w('rPr')); sz = rpr.find(w('sz')) if rpr is not None else None
        om = restyle(copy.deepcopy(oms[int(hit[1])]), sz)
        run.addprevious(om); run.getparent().remove(run)
    parts['word/document.xml'] = etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, data in parts.items():
            if not n.endswith('/'): z.writestr(n, data)

main(sys.argv[1], sys.argv[2], sys.argv[3])
