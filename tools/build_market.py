"""打包 WorkBuddy 技能市场（开放平台）上传用的 zip。

用法: python tools/build_market.py [输出目录]
默认输出到 <repo>/dist/exam-paper-review-workbuddy-v{version}.zip

说明: 仓库根目录的 SKILL.md 只保留 name/description，保证跨客户端兼容；
市场要求 display_name/description_zh/version 等展示字段，由本脚本在打包时注入。
"""
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "dist"

META = {
    "display_name": "高中物理试题审读",
    "display_name_en": "High School Physics Exam Review",
    "description_zh": "逐题复核高中物理试题与试卷：查科学性错误、条件缺失、答案漏洞与表述问题，按必改/建议/通过分级给出修改建议，并生成版式规范的 Word 审阅报告（公式为可编辑的 Word 原生公式）。",
    "description_en": (
        "Review high school physics exam papers item by item like a senior exam-committee reviewer: "
        "catch scientific errors, missing conditions, answer gaps and wording issues, grade each "
        "comment as must-fix / suggested / pass, and produce a well-formatted Word review report "
        "(formulas as editable native Word equations)."
    ),
    "author": "iamatium",
    "examples_zh": [
        "用 exam-paper-review 审一下这份高三物理模拟卷，并出一份 Word 审阅报告",
        "检查这份物理试卷的参考答案，标出必改项和依据",
        "把这份物理期末卷的题目按难度从易到难排个序",
    ],
    "examples_en": [
        "Review this senior-high physics mock exam with exam-paper-review and produce a Word report",
        "Check the answer key of this physics paper and list must-fix issues with reasons",
        "Rank the questions in this physics final exam from easiest to hardest",
    ],
}


def split_frontmatter(text: str):
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        raise SystemExit("SKILL.md 缺少 YAML frontmatter")
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            return lines[1:i], "\n".join(lines[i + 1 :]).lstrip("\n")
    raise SystemExit("SKILL.md frontmatter 未闭合")


def q(s: str) -> str:
    # JSON 字符串即合法的 YAML 双引号标量，可避免中文冒号/引号解析出错
    return json.dumps(s, ensure_ascii=False)


def main():
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    meta_lines, body = split_frontmatter((ROOT / "SKILL.md").read_text(encoding="utf-8"))
    meta = {}
    for line in meta_lines:
        if ":" in line and not line.startswith((" ", "\t")):
            k, v = line.split(":", 1)
            meta[k.strip()] = v.strip()

    fm = [
        "---",
        f"name: {meta['name']}",
        f"display_name: {q(META['display_name'])}",
        f"display_name_en: {q(META['display_name_en'])}",
        f"description: {q(meta['description'])}",
        f"description_zh: {q(META['description_zh'])}",
        f"description_en: {q(META['description_en'])}",
        f"version: {version}",
        f"author: {q(META['author'])}",
        "examples_zh:",
        *[f"  - {q(x)}" for x in META["examples_zh"]],
        "examples_en:",
        *[f"  - {q(x)}" for x in META["examples_en"]],
        "---",
        "",
    ]
    skill_md = "\n".join(fm) + body + "\n"

    try:
        import yaml

        parsed = yaml.safe_load("\n".join(fm[1:-2]))
        required = [
            "name", "display_name", "display_name_en", "description",
            "description_zh", "description_en", "version", "author",
        ]
        missing = [k for k in required if not parsed.get(k)]
        if missing:
            raise SystemExit(f"frontmatter 缺字段: {missing}")
        if len(parsed.get("examples_zh", [])) > 3 or len(parsed.get("examples_en", [])) > 3:
            raise SystemExit("examples 超过 3 条")
        print("yaml 校验通过，字段:", ", ".join(parsed.keys()))
    except ImportError:
        print("未安装 PyYAML，跳过 yaml 校验")

    files = {"SKILL.md": skill_md}
    for sub in ("references", "scripts"):
        d = ROOT / sub
        if d.is_dir():
            for p in sorted(d.rglob("*")):
                if p.is_file() and "__pycache__" not in p.parts:
                    files[p.relative_to(ROOT).as_posix()] = p.read_text(encoding="utf-8")

    OUT.mkdir(parents=True, exist_ok=True)
    zip_path = OUT / f"exam-paper-review-workbuddy-v{version}.zip"
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for rel, content in files.items():
            z.writestr(rel, content)
    size = zip_path.stat().st_size
    assert size < 3 * 1024 * 1024, "zip 超过 3MB"
    print(f"生成: {zip_path}  ({size} 字节)")
    for rel in files:
        print("  ", rel)


if __name__ == "__main__":
    main()
