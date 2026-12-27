"""把 build.js 生成的占位符 ⟦Mn⟧ 替换为 Word 原生公式（OMML），仅使用 Python 标准库。

支持的 LaTeX 子集：字母与数字、希腊字母、上下标（含组合）、\\frac、\\dfrac、\\sqrt、
\\mathrm、\\text、\\cos 等函数名、常用符号（= + - < ≤ ⇒ · × 等）、空格命令（\\quad \\, \\;）、花括号分组。
同时校正 --latex-img 生成的图片公式基线（若有）。"""
import sys, re, json, zipfile
from xml.sax.saxutils import escape

M = 'http://schemas.openxmlformats.org/officeDocument/2006/math'
NS = f'xmlns:m="{M}"'
SYMS = {'theta': 'θ', 'lambda': 'λ', 'pi': 'π', 'Delta': 'Δ', 'omega': 'ω', 'mu': 'μ', 'cdot': '·',
        'times': '×', 'pm': '±', 'approx': '≈', 'neq': '≠', 'leq': '≤', 'geq': '≥', 'Rightarrow': '⇒', 'infty': '∞'}
SPACES = {'quad': ' ', 'qquad': '  ', ',': ' ', ';': ' ', ' ': ' ', '!': ''}
FUNCS = {'sin', 'cos', 'tan', 'ln', 'log', 'exp'}


def classify(ch):
    if '\u4e00' <= ch <= '\u9fff': return 'text'
    if ch == 'v': return 'v'
    if ch in 'πΔ': return 'up'
    if ch.isalpha(): return 'it'
    if ch.isdigit() or ch in '().,[]|:': return 'up'
    return 'op'


class Parser:
    def __init__(self, src, sz):
        self.s, self.i, self.sz, self.force = src, 0, sz, None

    def run(self, ch, kind=None):
        kind = kind or classify(ch)
        if self.force == 'text': kind = 'text'
        elif self.force == 'up' and kind in ('it', 'v'): kind = 'up'
        mpr = {'text': '<m:rPr><m:nor/></m:rPr>', 'up': '<m:rPr><m:sty m:val="p"/></m:rPr>',
               'op': '<m:rPr><m:sty m:val="p"/></m:rPr>'}.get(kind, '')
        font = 'Cambria Math' if kind == 'op' else 'Book Antiqua' if kind == 'v' else 'Times New Roman'
        ital = '<w:i/>' if kind in ('it', 'v') else ''
        wpr = f'<w:rPr><w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}" w:eastAsia="宋体"/>{ital}{self.sz}</w:rPr>'
        return f'<m:r>{mpr}{wpr}<m:t xml:space="preserve">{escape(ch)}</m:t></m:r>'

    def render(self, atoms):
        out = []
        for a in atoms:
            base = f'<m:e>{a["xml"]}</m:e>'
            if a.get('sub') and a.get('sup'):
                out.append(f'<m:sSubSup><m:sSubSupPr/>{base}<m:sub>{a["sub"]}</m:sub><m:sup>{a["sup"]}</m:sup></m:sSubSup>')
            elif a.get('sub'):
                out.append(f'<m:sSub><m:sSubPr/>{base}<m:sub>{a["sub"]}</m:sub></m:sSub>')
            elif a.get('sup'):
                out.append(f'<m:sSup><m:sSupPr/>{base}<m:sup>{a["sup"]}</m:sup></m:sSup>')
            else:
                out.append(a['xml'])
        return ''.join(out)

    def expect(self, ch):
        if self.i >= len(self.s) or self.s[self.i] != ch:
            raise ValueError(f'公式缺少 {ch!r}：{self.s}')
        self.i += 1

    def seq(self, closing=False):
        atoms = []
        while self.i < len(self.s):
            c = self.s[self.i]
            if c == '}':
                if closing: break
                raise ValueError(f'公式多余的 }}：{self.s}')
            if c in '_^':
                self.i += 1
                arg = self.arg()
                if not atoms: atoms.append({'xml': ''})
                atoms[-1]['sub' if c == '_' else 'sup'] = arg
            elif c == '{':
                self.i += 1
                atoms += self.seq(True)
                self.expect('}')
            elif c == '\\':
                atoms += self.command()
            elif c.isspace():
                self.i += 1
            else:
                atoms.append({'xml': self.run(c)})
                self.i += 1
        return atoms

    def arg(self):
        if self.i < len(self.s) and self.s[self.i] == '{':
            self.i += 1
            atoms = self.seq(True)
            self.expect('}')
            return self.render(atoms)
        if self.i < len(self.s) and self.s[self.i] == '\\':
            return self.render(self.command())
        c = self.s[self.i]; self.i += 1
        return self.run(c)

    def command(self):
        self.i += 1  # 跳过反斜杠
        name = re.match(r'[A-Za-z]+|.', self.s[self.i:], re.S).group(0)
        self.i += len(name)
        if name in ('frac', 'dfrac', 'tfrac'):
            num, den = self.arg(), self.arg()
            return [{'xml': f'<m:f><m:num>{num}</m:num><m:den>{den}</m:den></m:f>'}]
        if name == 'sqrt':
            e = self.arg()
            return [{'xml': f'<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>{e}</m:e></m:rad>'}]
        if name in ('mathrm', 'textrm', 'text', 'mbox'):
            prev, self.force = self.force, ('up' if name in ('mathrm', 'textrm') else 'text')
            x = self.arg()
            self.force = prev
            return [{'xml': x}]
        if name in SPACES:
            return [{'xml': self.run(SPACES[name], 'op')}] if SPACES[name] else []
        if name in SYMS:
            ch = SYMS[name]
            return [{'xml': self.run(ch)}]
        if name in FUNCS:
            return [{'xml': ''.join(self.run(c, 'up') for c in name)}]
        if name in ('left', 'right'):
            return []
        raise ValueError(f'公式中暂不支持命令 \\{name}，请改写或在 post.py 中补充')


def to_omml(tex, sz):
    p = Parser(tex, sz)
    atoms = p.seq(False)
    return f'<m:oMath {NS}>{p.render(atoms)}</m:oMath>'


RUN_PH = re.compile(r'<w:r(?: [^>]*)?>(?:(?!</w:r>).)*?⟦M(\d+)⟧(?:(?!</w:r>).)*?</w:r>', re.S)
RUN_IMG = re.compile(r'<w:r(?: [^>]*)?>(?:(?!</w:r>).)*?name="eq:(\d+)"(?:(?!</w:r>).)*?</w:r>', re.S)


def fix_baseline(xml):
    def repl(mo):
        run, half = mo.group(0), int(mo.group(1))
        if half == 0: return run
        pos = f'<w:position w:val="-{half}"/>'
        if '<w:rPr>' in run: return run.replace('</w:rPr>', pos + '</w:rPr>', 1)
        return re.sub(r'(<w:r(?: [^>]*)?>)', r'\1<w:rPr>' + pos + '</w:rPr>', run, count=1)
    return RUN_IMG.sub(repl, xml)


def main(src, fjson, out):
    formulas = json.load(open(fjson, encoding='utf8'))
    zin = zipfile.ZipFile(src)
    parts = {n: zin.read(n) for n in zin.namelist()}
    zin.close()
    xml = parts['word/document.xml'].decode('utf8')

    def repl(mo):
        run = mo.group(0)
        sz = re.search(r'<w:sz w:val="\d+"/>', run)
        return to_omml(formulas[int(mo.group(1))], sz.group(0) if sz else '')
    xml = RUN_PH.sub(repl, xml)
    xml = fix_baseline(xml)
    parts['word/document.xml'] = xml.encode('utf8')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, data in parts.items():
            if not n.endswith('/'): z.writestr(n, data)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
