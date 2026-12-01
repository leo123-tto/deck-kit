#!/usr/bin/env python3
"""示例：一场虚构的 15 分钟分享「怎么准备一场分享」，8 页，把 deck-kit 的版式和功能各用一遍。
用法（在仓库根目录）：
    python3 examples/basic/build_deck.py                         # 默认中性主题
    python3 examples/basic/build_deck.py --theme graphite-lime   # 换成示例主题「石墨荧绿」
生成 examples/basic/index.html，双击打开，或者双击同目录的「开讲.command」用本地服务打开。
自己起一场：把整个 examples/basic/ 复制出去，改这个文件里 sys.path 那一行指到 deck-kit，再改内容。
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", ".."))   # deck-kit 仓库根目录；复制出去以后改成 deck-kit 所在的路径
import kit  # noqa: E402
from kit import DOT, ICON, chrome as _chrome, head, icon, pen, slide  # noqa: E402

OUT_DIR = HERE                                       # index.html、media/、demo/、images/ 都在这个目录
THEME = sys.argv[sys.argv.index("--theme") + 1] if "--theme" in sys.argv else "neutral"
DECK = "怎么准备一场分享 · 示例"
MAIN = 8


def chrome(right=None):
    return _chrome(DECK, right or f"<b>@@N@@</b> / {MAIN}")


slides = []

# 01 封面（深色，背景最显眼）：开场那句是全页最大的字
slides.append(slide("cover", f"""
    {chrome()}
    <div class="k-cover">
      <h1 data-in>一场分享，<br>{pen("先想清楚")}只讲一件事{DOT}</h1>
      <div class="k-sign" data-in><b>示例讲者</b><span>deck-kit 示例 · 内容为虚构</span></div>
    </div>""", dark=True, field=1, mask="full", layout="SWISS-COVER-ASCII", animate="hero"))

# 02 视频页（深色）：放了视频，这页自动带演讲者遥控
slides.append(slide("intro-video", f"""
    {chrome()}
    <div class="k-videopage">
      <h2 class="k-word" data-in="left">先看<br>四十秒</h2>
      <div class="k-videoframe" data-in="scale">{kit.video(OUT_DIR, "media/sample.mp4", poster_at=2, missing="短片放到 media/sample.mp4")}</div>
    </div>""", dark=True, field=.35, mask="top", layout="S03", animate="statement"))

# 03 主线（浅色）：左边一句话，右边截图位；第二句按一下再出
slides.append(slide("mainline", f"""
    {chrome()}
    <div class="k-media">
      <div class="k-state">
        <h2 data-in>写稿只要一晚上，</h2>
        <div class="k-punch" data-step="1">功夫全在{pen("删稿")}那一步。</div>
      </div>
      {kit.shot(OUT_DIR, "images/outline.png", "讲稿大纲的截图（示例里故意空着，演示截图位的样子）", attrs='data-in="right"')}
    </div>""", field=.5, mask="bottom", layout="S09", animate="statement"))

# 04 三级台阶（浅色）：一级比一级高，最后一级是强调块
path = [
    ("folder", "先列材料", "手上有什么，全倒出来。", False),
    ("branch", "再挑主线", "只留一条能讲完的线。", False),
    ("pencil", "最后删稿", "删到每页只剩一句话。", True),
]
path_html = "".join(
    f'<div class="k-card{" k-accent" if on else ""}" data-in>{icon(ICON[ic])}'
    f'<div><div class="k-big">{t}</div><div class="k-body k-mute">{d}</div></div></div>'
    for ic, t, d, on in path)
slides.append(slide("steps", f"""
    {chrome()}
    {head("怎么准备", "三步：列、挑、删")}
    <div class="k-path">{path_html}</div>""", field=.4, mask="corner"))

# 05 左浅右深（整页出血）：先只有左边，按一下出右边，再按一下出结论
slides.append(slide("turn", f"""
    {chrome()}
    <div class="k-split">
      {head("一次转弯", "从「讲全」到「讲透」")}
      <div class="k-half" data-in>{icon(ICON["lock"])}<div class="k-tag">以前</div><div class="k-word">讲全</div>
        <div class="k-lead">每个点都提一句。</div></div>
      <div class="k-foot" data-step="2">听众只记得{pen("一件事")}。</div>
    </div>
    <div class="k-splitdark k-dark" data-step="1">{icon(ICON["pencil"])}<div class="k-tag">现在</div><div class="k-word">讲透</div>
      <div class="k-lead">只讲一件，讲到能复述。</div></div>""", cls="k-splitpage"))

# 06 互动演示（深色）：嵌一个网页铺满整页，翻页笔一下走一步，走到头交回幻灯
slides.append(slide("demo", f"""
    {kit.demo("demo/app.html", "一份讲稿的三次修改")}""", dark=True, layout="S04", animate="grid-reveal"))

# 07 对照（深色）：左边压暗，右边是强调块
slides.append(slide("versus", f"""
    {chrome()}
    {head("一页放什么", "不是提纲，是一句话")}
    <div class="k-vs">
      <div data-in><div class="k-tag">提纲式</div><div class="k-word">五个要点</div>
        <div class="k-lead">念给大家听。</div></div>
      <div data-in><div class="k-tag">一句话</div><div class="k-word">一个结论</div>
        <div class="k-lead">剩下的用嘴讲。</div></div>
    </div>""", dark=True, field=.5, mask="top"))

# 08 收尾金句（深色，背景最显眼；第二句按一下再出）
slides.append(slide("closing", f"""
    {chrome(f"<b>{MAIN}</b> / {MAIN}")}
    <div class="k-state k-quote">
      <h2 data-in>能删的都删了，<br>剩下的才是要讲的。</h2>
      <div class="k-punch" data-step="1">谢谢大家。</div>
    </div>""", dark=True, field=.9, mask="full", layout="S09", animate="statement"))

notes = [
    dict(id="cover", title="开场", section="开场", minutes=1, purpose="一句话说清今天讲什么",
         talk=["大家好", "今天只讲一件事", "一场分享，先想清楚只讲一件事"], transition="先看一段短片"),
    dict(id="intro-video", title="先看四十秒", section="开场", minutes=1, purpose="示范视频页",
         talk=["播之前不多说", "直接按一下播放", "播完直接翻下一页"], transition="片子里看着挺简单的",
         cue="开讲前先在投屏窗口点一次「点这里进入全屏」。到这页按 → 或空格开始播，只有投屏出声；空格暂停，Esc 或 ← 收起，播完再按 → 翻下一页"),
    dict(id="mainline", title="功夫在删稿", section="为什么", minutes=1, purpose="点出主线",
         talk=["写稿其实很快", "一晚上就能写完", "真正花时间的是删"], transition="具体分三步"),
    dict(id="steps", title="三步", section="怎么做", minutes=2, purpose="列、挑、删",
         talk=["第一步把手上的材料全倒出来", "第二步只挑一条能讲完的线", "第三步删，删到每页只剩一句话"],
         transition="删的时候，我转过一次弯"),
    dict(id="turn", title="一次转弯", section="怎么做", minutes=2, purpose="从讲全到讲透",
         talk=["以前我总想讲全", "后来发现听众只记得一件事", "所以现在只讲一件，讲透"],
         transition="看一份讲稿具体怎么改"),
    dict(id="demo", title="演示：三次修改", section="看演示", minutes=3, purpose="示范内嵌互动网页",
         talk=["看一份讲稿是怎么改的", "第一次先放结果，第二次说清难点", "第三次只留一件事"],
         transition="改完以后，一页上放什么",
         cue="翻页笔一下走一步；第一步按 ← 回上一页，最后一步按 → 翻到下一页"),
    dict(id="versus", title="一页放什么", section="怎么做", minutes=2, purpose="提纲式 vs 一句话",
         talk=["一页不是提纲", "放一句结论", "剩下的用嘴讲"], transition="最后一句话"),
    dict(id="closing", title="收尾", section="收尾", minutes=1, purpose="金句收尾",
         talk=["能删的都删了", "剩下的才是要讲的", "谢谢大家"], transition="进入答问"),
]

assert len(slides) == MAIN
slides = [s.replace("@@N@@", f"{i:02d}") for i, s in enumerate(slides, 1)]
kit.assemble(slides, notes, os.path.join(OUT_DIR, "index.html"), title="怎么准备一场分享 · deck-kit 示例", theme=THEME)
print(f"生成：{os.path.join(OUT_DIR, 'index.html')}（{len(slides)} 页，主题 {THEME}）")
