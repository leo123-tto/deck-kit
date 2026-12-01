"""deck-kit：讲课 / 分享用的网页幻灯底版（演讲者模式遥控视频、深浅交替的版式、动态背景、断网可用）。

每一场的 build_deck.py 只写这一场的内容（每页放什么、讲稿备注），其余都从这里取：
  - 视觉：themes/*.css（主题令牌）+ css/deck.css（版式、点缀、动效）
  - 功能：js/core.js（两窗口消息、按键转发）、steps.js（分步出现）、video.js（视频遥控）、audio.js（声音输出）、
          field.js（动态背景）、demo.js（内嵌互动网页）
  - 断网：本地字体、动画库（assets/），生成时拷进这一场的 ppt/assets/
生成出来的 index.html 自带全部样式和脚本，ppt/ 文件夹可以整个拷走，不依赖本目录。
套的模板是归藏 guizang-ppt-skill 的 template-swiss.html（AGPL-3.0），随仓库放在 vendor/，见 NOTICE。
用法见 SKILL.md 和 README.md。
"""
import base64
import filecmp
import json
import os
import re
import shutil
import subprocess

KIT = os.path.dirname(os.path.abspath(__file__))
VENDOR_TEMPLATE = os.path.join(KIT, "vendor", "guizang-ppt-skill", "template-swiss.html")
# 生成的 index.html 头部会写明出处和许可（AGPL 要求分发时告知源码在哪）
REPO_URL = "https://github.com/leo123-tto/deck-kit"
UPSTREAM_URL = "https://github.com/op7418/guizang-ppt-skill"


def find_template(template=None):
    """模板从哪来，按顺序：参数 template → 环境变量 DECKKIT_TEMPLATE（文件）→ GUIZANG_PPT_SKILL_DIR（另装的 guizang 技能目录）
    → 仓库随附的 vendor/ 副本（锁定版本，verify 全过的就是这一份）"""
    cands = [template, os.environ.get("DECKKIT_TEMPLATE")]
    if os.environ.get("GUIZANG_PPT_SKILL_DIR"):
        cands.append(os.path.join(os.path.expanduser(os.environ["GUIZANG_PPT_SKILL_DIR"]), "assets", "template-swiss.html"))
    cands.append(VENDOR_TEMPLATE)
    for c in cands:
        if c and os.path.isfile(os.path.expanduser(c)):
            return os.path.expanduser(c)
    raise FileNotFoundError("找不到 template-swiss.html：检查 DECKKIT_TEMPLATE / GUIZANG_PPT_SKILL_DIR，或者恢复 vendor/guizang-ppt-skill/")


def find_theme(theme):
    """theme 是 themes/ 下的名字（neutral、graphite-lime），或者一个 .css 文件路径"""
    for c in (theme, os.path.join(KIT, "themes", f"{theme}.css")):
        if c and os.path.isfile(os.path.expanduser(c)):
            return os.path.expanduser(c)
    names = sorted(f[:-4] for f in os.listdir(os.path.join(KIT, "themes")) if f.endswith(".css"))
    raise FileNotFoundError(f"没有这个主题：{theme}（现成的：{', '.join(names)}；也可以给一个 .css 路径）")


def _read(rel):
    return open(os.path.join(KIT, rel), encoding="utf-8").read()


def _data_uri(path):
    mime = {".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp"}
    b = open(path, "rb").read()
    return f"data:{mime.get(os.path.splitext(path)[1].lower(), 'application/octet-stream')};base64," + base64.b64encode(b).decode()


def esc_attr(s):
    return s.replace("&", "&amp;").replace('"', "&quot;")


def fs(x):
    """字号：x 是占画面宽度的百分比；16:9 以外的窗口按高度封顶"""
    return f"min({x}vw,{x * 1.7778:.3f}vh)"


def _expand(css):
    return re.sub(r"fs\(([\d.]+)\)", lambda m: fs(float(m.group(1))), css)


# ---------------- 版式零件（每场的 build_deck.py 拿这些拼页面）----------------
DOT = '<span class="k-dot"></span>'          # 方点：结束、分隔
PENDING = []                                 # 还空着的截图位，生成完打印出来


def pen(text):
    """荧光笔：一页最多一处"""
    return f'<span class="k-pen">{text}</span>'


def chrome(label, right):
    """页眉：左边标志（默认是强调色小方块，assemble(mark=...) 可换成自己的图）+ 这一场的名字，右边页码"""
    return f'<div class="k-chrome"><div class="l"><i class="k-mark"></i>{label}</div><div class="r">{right}</div></div>'


def head(kicker, title):
    """kicker 是这一段的名字（同一段的几页共用），title 是这一页讲的事"""
    return (f'<div class="k-head"><div class="k-kicker" data-in>{kicker}</div>'
            f'<h2 class="k-title" data-in>{title}</h2></div>')


def slide(sid, body, dark=False, field=0, mask="side", cls="", layout="S16", animate="field-notes", after=""):
    """一页。dark=深色页；field=动态背景强度 0~1（0 不要）；mask=背景出现在哪（side/full/top/bottom/corner）。
    layout / animate 是给模板自带校验看的登记名，不影响样子。"""
    f = f' data-field="{field}" data-field-mask="{mask}"' if field else ""
    return (f'\n<section class="slide{" dark" if dark else ""}" data-layout="{layout}" data-animate="{animate}" data-slide-id="{sid}"{f}>\n'
            f'  <div class="canvas-card k-page {cls}">\n{body}\n  </div>\n{after}</section>')


def icon(d, cls="k-ico"):
    """线条图标，d 是 24×24 画布上的 path"""
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="{d}"/></svg>'


ICON = dict(
    phone="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
    branch="M6 8v8M18 10a6 6 0 0 1-6 6H8M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM20 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
    folder="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
    lock="M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2zM8 11V8a4 4 0 0 1 8 0v3",
    pencil="M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
)


def frame(inner, cls="", attrs=""):
    """窗口框：放截图用"""
    return f'<div class="k-frame {cls}" {attrs}><div class="k-frame-bar"><i></i><i></i><i></i></div>{inner}</div>'


def shot(out_dir, path, alt, cls="", attrs=""):
    """截图位：图在就放图；不在就是一张「打了码的列表」的样子，不放字。图放进 ppt/ 下对应路径后重新生成即可"""
    if os.path.exists(os.path.join(out_dir, path)):
        return frame(f'<img src="{esc_attr(path)}" data-image-slot="screenshot" alt="{esc_attr(alt)}">', cls, attrs)
    PENDING.append((path, alt))
    rows = "".join('<div class="k-slot-row"><span class="m"></span><span></span><span class="m"></span><span class="g"></span></div>' for _ in range(7))
    return frame(f'<div class="k-slot" data-pending="{esc_attr(path)}" role="img" aria-label="{esc_attr(alt)}（截图待补）">{rows}</div>', cls, attrs)


def video_poster(out_dir, video_rel, at=3.0):
    """给视频抽一帧当封面（同名 _poster.jpg），已有就不重抽；没装 ffmpeg 就不要封面"""
    src = os.path.join(out_dir, video_rel)
    rel = os.path.splitext(video_rel)[0] + "_poster.jpg"
    dst = os.path.join(out_dir, rel)
    if not os.path.exists(src):
        return ""
    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src):
        try:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(at), "-i", src, "-frames:v", "1", "-q:v", "3", dst], check=True)
        except Exception:
            return ""
    return rel


def video(out_dir, src, poster_at=3.0, missing="短片放到 media/ 下"):
    """视频块：放进任何一页，那一页就自动有演讲者遥控（见 js/video.js）。src 相对 ppt/ 目录"""
    poster = video_poster(out_dir, src, poster_at)
    p = f' poster="{esc_attr(poster)}"' if poster else ""
    return (f'<div class="kit-video"><div class="kit-video-missing">{missing}</div>'
            f'<video data-kit-video src="{esc_attr(src)}"{p} preload="metadata" playsinline muted '
            f'onerror="this.parentNode.classList.add(\'is-missing\')"></video><span class="kit-video-play" aria-hidden="true"></span></div>')


def demo(src, title="互动演示"):
    """内嵌互动网页，铺满整页（见 js/demo.js）"""
    return (f'<div data-demo-stage class="kit-demo" data-in="fade"><iframe src="{esc_attr(src)}" title="{esc_attr(title)}"></iframe></div>')


def _copy(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if not os.path.exists(dst) or not filecmp.cmp(src, dst, shallow=False):
        shutil.copy2(src, dst)


def _sync_assets(out_dir):
    """字体、动画库（连同各自的许可）拷进这一场的 ppt/assets/，断网、file:// 直接打开都能用；再放一个一键启动脚本"""
    dst_root = os.path.join(out_dir, "assets")
    for rel in ["motion.umd.js", "demo-bridge.js"] + ["fonts/" + f for f in sorted(os.listdir(os.path.join(KIT, "assets", "fonts")))]:
        _copy(os.path.join(KIT, "assets", rel), os.path.join(dst_root, rel))
    for f in sorted(os.listdir(os.path.join(KIT, "licenses"))):
        _copy(os.path.join(KIT, "licenses", f), os.path.join(dst_root, "licenses", f))
    # 一键启动：双击「开讲.command」（macOS）用本地服务打开，能选声音输出设备；别的系统在 ppt/ 下跑 python3 _tools/serve.py .
    _copy(os.path.join(KIT, "tools", "serve.py"), os.path.join(out_dir, "_tools", "serve.py"))
    cmd = os.path.join(out_dir, "开讲.command")
    body = ('#!/bin/zsh\n# 双击我打开幻灯。和直接双击 index.html 的区别：这样打开，演讲者模式里能选声音从哪个设备出。\n'
            'cd "$(dirname "$0")" || exit 1\nPY=$(command -v python3 || echo /usr/bin/python3)\nexec "$PY" _tools/serve.py .\n')
    if not os.path.exists(cmd) or open(cmd, encoding="utf-8").read() != body:
        open(cmd, "w", encoding="utf-8").write(body)
    os.chmod(cmd, 0o755)


def _mark_css(mark):
    """mark：一个图（深浅页通用），或 (浅色页用, 深色页用) 两个图。不给就是强调色小方块"""
    if not mark:
        return ""
    light, dark = (mark, mark) if isinstance(mark, str) else mark
    box = ".k-mark{width:fs(1.9);height:fs(1.9);background:url(%s) center/contain no-repeat}"
    return (_expand(box % _data_uri(light)) + "\n.slide.dark .k-mark,.k-dark .k-mark{background-image:url(" + _data_uri(dark) + ")}\n"
            + ".kit-gate-mark{width:9vh;height:9vh;background:url(" + _data_uri(dark) + ") center/contain no-repeat}\n")


def assemble(slides, notes, out_path, title, theme="neutral", mark=None, field_tokens=None, template=None,
             extra_css="", extra_js="", js=("core", "enter", "steps", "field", "audio", "video", "demo")):
    """slides：每页一段 <section class="slide" data-slide-id=...>；notes：和 slides 一一对应的讲稿备注（dict，带 id）。
    theme：themes/ 下的名字或 .css 路径；mark：页眉和投屏遮罩上的标志图（可选）；field_tokens：动态背景里飘的字符（可选）。
    只拼装，不就地改模板：模板头 + 幻灯 + 模板尾，再注入底版的样式和脚本。"""
    template = find_template(template)
    tpl = open(template, encoding="utf-8").read()
    out_dir = os.path.dirname(os.path.abspath(out_path))
    ids = re.findall(r'data-slide-id="([^"]+)"', "".join(slides))
    assert len(ids) == len(slides) == len(set(ids)), "每页要有唯一的 data-slide-id"
    assert [n["id"] for n in notes] == ids, "讲稿备注要和幻灯一一对应、顺序一致"

    notes_js = "const SPEAKER_NOTES = " + json.dumps(notes, ensure_ascii=False, indent=2) + ";\nwindow.__SPEAKER_NOTES__ = SPEAKER_NOTES;\n"
    deck_open = tpl.index('<div id="deck">') + len('<div id="deck">')
    nav_start = tpl.index('<div id="nav">')
    deck_close = tpl.rindex('</div>', 0, nav_start)
    notes_start = tpl.index('<script>\nconst SPEAKER_NOTES')
    notes_end = tpl.index('</script>', notes_start)
    html = (tpl[:deck_open] + "\n" + "\n".join(slides) + "\n\n"
            + tpl[deck_close:notes_start] + "<script>\n" + notes_js + tpl[notes_end:])
    html = html.replace('data-theme="ikb"', 'data-theme="brand"', 1)
    notice = (f"<!-- 由 deck-kit 生成（AGPL-3.0，源码：{REPO_URL}），模板来自归藏 guizang-ppt-skill（AGPL-3.0，{UPSTREAM_URL}）。"
              "本文件按 AGPL-3.0 分发；字体 Inter / JetBrains Mono 为 SIL OFL 1.1，Motion 为 MIT，许可见 assets/licenses/。 -->\n")
    html = html.replace("<head>", "<head>\n" + notice, 1)
    html = re.sub(r"<title>.*?</title>", lambda m: f"<title>{title}</title>", html, count=1)

    # 样式：品牌主题 + 版式 + 视频
    css = (open(find_theme(theme), encoding="utf-8").read() + "\n" + _expand(_read("css/deck.css")) + "\n" + _read("css/video.css") + "\n"
           + _mark_css(mark) + extra_css)
    last_style = html.rindex("</style>", 0, html.index('<div id="deck">'))
    html = html[:last_style] + "\n/* ===== deck-kit ===== */\n" + css + html[last_style:]

    # 断网可用：字体、图标、动效全走本地
    f0 = html.index("<!-- GZ:FONTS:START"); f1 = html.index("<!-- GZ:FONTS:END -->") + len("<!-- GZ:FONTS:END -->")
    html = html[:f0] + '<link rel="stylesheet" href="assets/fonts/fonts.css">' + html[f1:]
    lucide = '<script src="https://unpkg.com/lucide@latest/dist/umd/lucide.min.js"></script>\n<script>lucide.createIcons();</script>\n'
    assert html.count(lucide) == 1; html = html.replace(lucide, "")
    # 动效：file:// 下 import() 会被浏览器拦，改成普通 <script src> 加载 UMD 版（全局 Motion）
    m0 = html.index("<script type=\"module\">\nlet motion;"); m1 = html.index("if(motion){", m0)
    html = (html[:m0] + '<script src="assets/motion.umd.js"></script>\n<script type="module">\nconst motion = window.Motion;\n'
            "if(!motion) document.querySelectorAll('[data-anim]').forEach(el=>{el.style.opacity='1';el.style.transform='none'});\n\n"
            + html[m1:])

    # 脚本：放在 </body> 前，模板自己的脚本（翻页、演讲者模式）已经跑完
    tokens = "<script>window.DECKKIT_FIELD_TOKENS = " + json.dumps(list(field_tokens), ensure_ascii=False) + ";</script>\n" if field_tokens else ""
    scripts = tokens + "".join(f"<script>\n/* deck-kit · {n}.js */\n{_read(f'js/{n}.js')}\n</script>\n" for n in js) + extra_js
    end = html.rindex("</body>")
    html = html[:end] + scripts + html[end:]

    assert not re.search(r"(src|href)=[\"']https?://", html), "还有外部资源"
    assert "[必填]" not in html, "模板占位没清干净"
    assert html.rstrip().endswith("</html>")
    assert len(re.findall(r'<section class="slide[^>]*data-slide-id=', html)) == len(slides)
    _sync_assets(out_dir)
    open(out_path, "w", encoding="utf-8").write(html)
    for path, alt in PENDING:
        print(f"  截图位还空着：{path}（{alt}）")
    return html
