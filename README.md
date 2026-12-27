# exam-paper-review

> 高中物理（及中学理科）试题审读 Agent Skill：像命题组审题专家一样逐题复核，找出科学性错误、条件缺失、答案漏洞与表述问题，并生成版式规范的 Word 审阅报告。

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Agent Skill](https://img.shields.io/badge/Agent%20Skill-SKILL.md-1F3A5F)
![Version](https://img.shields.io/badge/version-1.2.0-1F3A5F)

当前版本 **v1.2.0**（20261227）。

## 它能做什么

- **逐题复核，不照抄答案**：先不看参考答案独立解一遍，再与答案对照，多选逐项判断。
- **多维度审查**：科学性、规范性、命题质量、高考方向、课程标准、文字规范、物理量字体、难度排序。
- **抓住真实问题**：条件缺失、答案不唯一、数据违背实际（如重力加速度超出范围）、受力图/实验图错误、超纲或课标依据不足。
- **意见可落地**：每条意见都写清「问题｜依据｜修改建议」，并区分 **必改 / 建议 / 通过**；改数据时提醒同步改答案和插图。
- **规范版式 Word 报告**：A4（上下 2.5 cm、左右 2.8 cm），藏青主色，表头跨页重复，题号与状态标签水平居中，难度排序等统计表整表数据居中，段落两端对齐、首行缩进两字。
- **公式规范排版**：公式默认全部转为 Word 原生公式（OMML，分式、根式为公式结构，可在 MathType、AxMath 中编辑）；单个字母或希腊字母直接写成普通字符；需要 LaTeX 级根号横线时可加 `--latex-img` 改用 XeLaTeX 图片。物理量斜体（速度 v 用 Book Antiqua），数字、单位、说明性下标正体。
- **轻量依赖**：默认只需 Node.js（`docx`）与 Python 3 标准库，不再需要 pandoc、XeLaTeX、poppler 或 lxml；缺依赖时给出明确提示。
- **文件名带时间标记**：交付文件按「名称 日期 时间」命名，便于归档核对。

## 审查维度

| 维度 | 关注点 |
|---|---|
| 科学性 | 概念、公式、数据、单位、图像标注、条件设置、答案与解析是否严谨一致 |
| 规范性 | 题干表述、物理符号、公式、上下标、计量单位、图表与排版 |
| 命题质量 | 情境真实性、条件充分性、问题设计、思维层次、难度是否匹配高三复习 |
| 高考方向 | 命题导向、题型结构、能力要求是否与现行高考一致 |
| 课程标准 | 是否符合现行课标，超纲或依据不足之处逐条指出 |
| 文字规范 | 错别字、语病、标点、物理符号 |
| 物理量字体 | 物理量斜体；速度 v 用 Book Antiqua 斜体；单位、数字、说明性下标正体 |
| 难度排序 | 预估每题得分率，给出由易到难排序（标注为经验预估） |

## 安装

### 方式一：直接放入 Agent 的 skills 目录

将本仓库的 `exam-paper-review/` 目录（或整个仓库改名）放入所用 Agent 的 skills 目录：

| 平台 | 建议位置 |
|---|---|
| WorkBuddy | `~/.workbuddy/skills/exam-paper-review/`（用户级）或项目内 `.workbuddy/skills/exam-paper-review/` |
| Claude Code | `~/.claude/skills/exam-paper-review/` |
| Codex | `~/.codex/skills/exam-paper-review/` |
| 其他支持 Agent Skills 的客户端 | 对应客户端的 skills 目录 |

> 本仓库根目录即技能目录（`SKILL.md` 在根目录），克隆后改名为 `exam-paper-review` 即可使用。

### 方式二：使用 .skill 包

在支持 `.skill` 导入的客户端中直接导入 `exam-paper-review.skill`：

- 直接下载：[Releases · exam-paper-review.skill](https://github.com/iamatium/exam-paper-review/releases/latest/download/exam-paper-review.skill)
- 或自行从仓库打包（zip 后改名为 `.skill`）：

```bash
git clone https://github.com/iamatium/exam-paper-review.git
cd exam-paper-review
zip -r exam-paper-review.skill SKILL.md references scripts README.md
```

## 使用

直接用自然语言触发，例如：

- 「帮我审一下这份高三物理模拟卷，并出一份 Word 审阅报告」
- 「这道题的选项和数据有没有问题？」
- 「检查这份试卷的参考答案」
- 「把这份卷子按难度排个序」
- 「这道题的条件够不够？会不会答案不唯一？」
- 「磨一下这道题，改写题干并给出修改说明」

Skill 会按「通读全卷与配图 → 独立解题 → 数据与条件核查 → 核对课标与近年高考结构 → 逐题记录意见 → 生成报告」的流程执行。

## 环境依赖

默认路径只需要 Node.js 与 Python 3，无需安装额外 Python 包：

| 组件 | 用途 | 说明 |
|---|---|---|
| Node.js + `docx` 包 | 生成 Word 文档 | 在技能目录执行 `npm install`；没有 `package.json` 时执行 `npm install docx --no-save` |
| Python 3（仅标准库） | 把公式占位符替换为 Word 原生公式（OMML） | `build.js` 以 `python3` 调用 `scripts/post.py`，Windows 需确认 `python3` 在 PATH 中 |
| LibreOffice（可选） | 转 PDF 逐页检查版式 | https://www.libreoffice.org/ |
| pdfplumber（可选） | 仅 `scripts/check_fonts.py` 字体初筛使用 | `pip install pdfplumber` |
| XeLaTeX + poppler（可选） | 仅 `build.js --latex-img` 时把分式、根式编译为图片 | 需 `txfonts` 宏包与 `Noto Serif CJK SC` 字体 |

仅做字体初筛时，只需要 Python 3 + `pdfplumber`：

```bash
python scripts/check_fonts.py 试卷.pdf
```

## 生成审阅报告

1. 按 `scripts/sample.json` 的结构写出本次审阅的 JSON。题目中的公式用 `$…$` 包住并写 LaTeX，例如 `$v_0$`、`$\dfrac{U}{Bd}$`；`derivation` 数组中写不带 `$` 的公式，单独居中成行；公式外的上下标写 `_{…}`、`^{…}`。统计类表格（如难度排序）在 `sections[].table` 中设 `centerAll: true`，整表数据居中。
2. 运行脚本生成 Word：
   ```bash
   node scripts/build.js data.json 审阅报告.docx
   ```
   脚本生成 Word 文档，并把公式转为 Word 原生公式（OMML，可在 MathType、AxMath 中编辑）；分式、根式、上下标等均为公式结构；单个字母或单个希腊字母（可带一个角标）直接写成普通字符。
   若需要根号横线经 LaTeX 精确排版，可加 `--latex-img`（需额外安装 XeLaTeX 与 pdftocairo，缺失时报错；默认不启用）：
   ```bash
   node scripts/build.js data.json 审阅报告.docx --latex-img
   ```
3. 用样例数据快速体验：
   ```bash
   node scripts/build.js scripts/sample.json sample-report.docx
   ```
4. 建议转换为 PDF 逐页检查，确认表格不溢出、标题不孤行、公式与上下标正确。
5. 交付文件名末尾加「日期 时间」，例如 `高三物理期末模拟题审阅报告 20261227 0858.docx`。

## 发布到 WorkBuddy 技能市场

技能已同步上架 WorkBuddy 市场（开放平台 `open.workbuddy.cn`）。市场包要求 `SKILL.md` 的 frontmatter 额外包含 `display_name`、`display_name_en`、`description_zh`、`description_en`、`version`、`author`、`examples_zh`、`examples_en`。仓库根目录的 `SKILL.md` 仍只保留 `name`、`description` 与 `metadata`，保证跨客户端兼容；市场字段在打包时注入，版本号取自 `package.json`：

```bash
python tools/build_market.py            # 生成 dist/exam-paper-review-workbuddy-v{version}.zip
```

zip 内 `SKILL.md` 位于包根层，只包含 `SKILL.md`、`references/`、`scripts/`，不附带 `.git`、`LICENSE`、`README.md` 与 `node_modules`（平台限制 3MB）。发新版时先递增 `package.json` 的 `version`，再重新打包、上传。

## 目录结构

```
.
├── SKILL.md                  # 技能主说明（触发词、审阅流程、意见写法、报告生成步骤）
├── references/
│   └── style.md              # Word 报告版式规范（页面、字体、配色、表格、公式）
├── scripts/
│   ├── build.js              # JSON → Word 报告（docx），分派 OMML / 可选 LaTeX 图片 / 普通字符
│   ├── post.py               # 占位符 → Word 原生公式（OMML，纯标准库解析 LaTeX；兼校正图片基线）
│   ├── check_fonts.py        # 试卷 PDF 物理量字体初筛（pdfplumber）
│   └── sample.json           # 报告输入样例
├── tools/
│   └── build_market.py       # 打包 WorkBuddy 市场上传用的 zip
├── package.json
├── LICENSE
└── README.md
```

## 更新记录

- **v1.2.0**（20261227）：轻量化。去掉对 pandoc、lxml 的依赖，公式转换改为 Python 标准库实现；分式、根式默认改为 Word 原生公式，LaTeX 图片改为可选（`--latex-img`）；缺少依赖时给出明确提示；`align_eq.py` 并入 `post.py`。
- **v1.1.2**（20261227）：难度排序等统计表的数据列水平居中（表格新增 `centerAll` 选项）。
- **v1.1.1**（20261227）：页边距上下 2.5 cm、左右 2.8 cm；取消页眉；表头、标签与题号水平居中；表格文字五号并上下居中；单字母公式改为普通字符；公式按 OMML 与 LaTeX 图片分别处理；交付文件名加时间标记。
- **v1.1.0**（20261227）：页边距改为上下 3.54 cm、左右 3.17 cm；段落两端对齐；公式内括号正体；分式与根式改用 LaTeX 编译。
- **v1.0.0**：审阅流程、检查维度、Word 版式、物理量字体、标题居中、首行缩进。

## 适用与边界

- 面向中学理科试题、试卷、模拟题及参考答案，**尤其适合高中物理**；其他理科可按同一流程迁移。
- 审阅结论是 AI 辅助意见，**最终仍应由教师 / 命题组人工复核**。
- 请勿上传启用前统考试题等涉密材料；上传前请按当地保密要求自行判断。
- 「难度排序」为经验预估，不是实测数据。

## License

[MIT](LICENSE) © 2026 iamatium
