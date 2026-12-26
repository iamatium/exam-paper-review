"""初筛试卷 PDF 中物理量字体：python check_fonts.py 试卷.pdf
输出仅供定位。单位、点的标号等本应正体，需看渲染图判断。插图若为位图或轮廓则查不到。"""
import sys, re, collections, pdfplumber

LETTER = re.compile(r'[A-Za-z\u0391-\u03c9\U0001D400-\U0001D7FF]')
with pdfplumber.open(sys.argv[1]) as pdf:
    for n, page in enumerate(pdf.pages, 1):
        chars = page.chars
        hits = collections.Counter()
        for i, c in enumerate(chars):
            t, font = c['text'], c['fontname'].split('+')[-1]
            if not LETTER.fullmatch(t):
                continue
            # 跳过单词和多字母单位中的字母
            near = [chars[k] for k in (i - 1, i + 1) if 0 <= k < len(chars)]
            if any(re.fullmatch('[A-Za-z]', x['text']) and abs(x['size'] - c['size']) < 0.5 and abs(x['top'] - c['top']) < 2
                   and min(abs(x['x0'] - c['x1']), abs(c['x0'] - x['x1'])) < 0.8 for x in near):
                continue
            f = font.lower().replace(' ', '').replace('-', '')
            math = ord(t) >= 0x1D400
            italic = math or 'italic' in f or 'oblique' in f or f.endswith(',i')
            want = 'bookantiqua' if t in ('v', '\U0001D463') else 'timesnewroman'
            if not (italic and want in f):
                hits[(t, font)] += 1
        if hits:
            print(f'第{n}页:', '；'.join(f'{t}[{f}]×{k}' for (t, f), k in sorted(hits.items())))
