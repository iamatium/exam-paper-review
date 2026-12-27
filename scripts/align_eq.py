"""给行内 LaTeX 公式图片设置基线偏移（docx-js 不支持）。"""
import sys, zipfile
from lxml import etree
W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
w = lambda t: f'{{{W}}}{t}'
z = zipfile.ZipFile(sys.argv[1]); parts = {n: z.read(n) for n in z.namelist()}; z.close()
root = etree.fromstring(parts['word/document.xml'])
for run in root.iter(w('r')):
    pr = run.find('.//{*}docPr')
    if pr is None or not pr.get('name', '').startswith('eq:') or pr.get('name') == 'eq:0': continue
    rpr = run.find(w('rPr'))
    if rpr is None:
        rpr = etree.Element(w('rPr')); run.insert(0, rpr)
    etree.SubElement(rpr, w('position')).set(w('val'), '-' + pr.get('name')[3:])
parts['word/document.xml'] = etree.tostring(root, xml_declaration=True, encoding='UTF-8', standalone=True)
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED) as out:
    for n, data in parts.items():
        if not n.endswith('/'): out.writestr(n, data)
