---
name: deck-kit
description: "上台讲课 / 分享 / 路演用的网页幻灯底版（单文件 HTML，基于 guizang-ppt-skill 的瑞士风模板和演讲者模式）。演讲者窗口遥控投屏上的视频（只有投屏出声、翻页笔两个键走完）、选声音输出设备、深浅交替的版式、荧光笔 / 方点 / 动态背景、内嵌互动网页、断网可用，带一套 Playwright 实测脚本。用户要做讲课 PPT、分享幻灯、课件、路演稿，或者要「接投影放视频」「演讲者模式」「翻页笔」「断网能放」时使用。不要用于：要 .pptx 文件、多人协作编辑、只要一张海报或单页图卡、发给别人读的长文档（导 PDF 即可）。"
---

# deck-kit

每一场只写内容（每页放什么、讲稿备注），样式和功能都从本仓库取。生成的是一个 `index.html` 加旁边的 `assets/`、`media/`，整个文件夹拷走就能放。

## 何时用
- 要上台讲、会接投影、可能放视频、可能断网：用它。
- 只要一份发给别人读的材料：照样可以用它做，然后用 `tools/pdf_notes.cjs` 导 PDF 发，不要发 HTML。
- 要 .pptx、要多人在线改：不适用。

## 起一套新的
1. 复制 `examples/basic/` 到新场次目录（连 `media/`、`demo/`、`images/`）。
2. 改 `build_deck.py`：`sys.path.insert(...)` 指到本仓库；`DECK` 场次名；`MAIN` 页数；每页 `slides.append(slide(...))`；`notes` 讲稿备注（顺序、`id` 和页面一一对应，否则生成时报错）。
3. `python3 build_deck.py [--theme graphite-lime]` 生成。还空着的截图位会打印出来。
4. 跑检查（见下文「上台前检查」），逐页看截图。

## 一页怎么写
```python
slides.append(slide("页面id", f"""
    {chrome()}
    {head("这一段的名字", "这一页讲的事")}
    <div class="k-duo"> … </div>""", dark=False, field=.4, mask="corner"))
```
- `dark=True` 深色页。按段落交替：封面、视频、金句、截图 / 演示、转折页用深色；讲解页、名单、二维码、答问用浅色；连着不超过两页同色。
- `field=0~1` 动态背景强度，`mask` 是它出现在哪：`full` 满屏（正文区压暗）、`side` 右侧、`top` 上沿、`bottom` 下沿、`corner` 右上角。一句话的页 0.9–1；有图有卡的讲解页 ≤0.5 且只放在没字的一边；内容满的页不写。
- 元素加 `data-in`（可选 `left` / `right` / `scale`）：翻到这页时依次入场。
- 元素加 `data-step="1"`、`"2"`：翻页笔按一下出一层。只在确实帮讲的页用，每用一处，台上多按一下。
- `{pen("几个字")}` 荧光笔，一页最多一处；`{DOT}` 方点，放句尾或小标题前。
- `{icon(ICON["lock"])}` 线条图标（现成：phone branch folder lock pencil；也可以传 24×24 的 path）。
- `{kit.video(OUT_DIR, "media/xx.mp4")}`：放视频，这页自动带演讲者遥控，不用另写。
- `{kit.shot(OUT_DIR, "images/xx.png", "说明")}`：截图位。图不在时是一张打了码的列表的样子，图放进去重新生成就换上。
- `{kit.demo("demo/app.html")}`：内嵌互动网页，铺满整页。网页那一侧引 `../assets/demo-bridge.js`，调 `DeckDemo.init({steps, show})`，见 `examples/basic/demo/app.html`。
- 页码：`chrome()` 里的 `@@N@@` 在最后统一替换成页码（见示例末尾）。

## 版式（css/deck.css 里的类名）
| 类名 | 长什么样 | 适合 |
|---|---|---|
| `k-cover` | 一句话最大，底下署名（`k-sign`） | 封面 |
| `k-videopage` + `k-videoframe` | 左边几个大字（`k-word`），右边带角标的视频框 | 开场片 |
| `k-media` | 左边一句话（`k-state`），右边截图出血到页边 | 主线、截图讲解 |
| `k-state` / `k-quote` | 一句话占一页，`k-punch` 是第二句 | 主线句、金句 |
| `k-path` | 三级台阶，一级比一级高，最后一级加 `k-accent` | 从哪来、几步走 |
| `k-say` + `k-pipe` | 一句话的气泡 + 一条流水线（最后一格加 `on`） | 先放结果 |
| `k-duo` | 两块并排，各带一幅线条小图（`k-fig`） | 两种错、两件事 |
| `k-tabs` + `k-route` + `k-base` | 一排分类夹 → 一句话 → 黑色底座 | 分类、落到底座 |
| `k-split` + `k-splitdark` | 左浅右深整页出血（slide 加 `cls="k-splitpage"`） | 转折、两个区 |
| `k-vs` | 左边压暗、右边强调块 | 两种做法对照 |
| `k-spec` | 左边深色终端卡（`k-term`）放原文，右边一本书的目录（`k-book`） | 给大家看原文 |
| `k-credits` | 两列名单 | 致谢 |
| `k-qr` | 左边两句话，右边二维码（`k-qrbox`） | 收尾、下载 |
| `k-qa` | 两张问答卡 | 答问备用 |
| `k-shotwrap` | 整页一个窗口框截图 | 真软件 |

连着两页不用同一个版式。通用零件：`k-card`、`k-accent`（每页最多一块强调块）、`k-big`、`k-lead`、`k-body`、`k-mute`、`k-tag`、`k-kicker`、`k-title`。

## 讲稿备注
`notes` 每条：`id`（= 页面 id）、`title`、`section`、`minutes`、`purpose`、`talk`（要讲的话，短句列表，3–5 条）、`transition`（带到下一页的话，上游校验器要求必填），可选 `delivery`（怎么讲）、`cue`（操作提示）、`fallback`（出状况怎么办）。演讲者视图里显示，`pdf_notes.cjs` 也用它。

## 主题和标志
`kit.assemble(slides, notes, out, title, theme="neutral", mark=None, field_tokens=None)`
- `theme`：`neutral`（默认）、`graphite-lime`，或者一个 `.css` 路径（复制 `themes/neutral.css` 改色值）。
- `mark`：一个图，或 `(浅色页用, 深色页用)`；不给就是强调色小方块。
- `field_tokens`：动态背景里飘的字符列表。

## 上台前检查
```sh
node <deck-kit>/tools/verify.cjs index.html --headless          # 直接双击打开的方式
node <deck-kit>/tools/verify.cjs index.html --headless --http   # 本地服务打开的方式
node <deck-kit>/tools/shots.cjs index.html 截图目录 1920 1080    # 逐页截图，逐张看
```
- `verify` 要求这一套里至少有一个视频页；有内嵌网页页时会顺带测键盘交接。不加 `--headless` 多测真全屏和选声音设备。
- 逐页看：字有没有压到页底导航线、深色页字够不够亮、截图位是不是都补上了。
- 另装了 guizang-ppt-skill 的，可以再跑它的 `scripts/validate-swiss-deck.mjs` 和 `validate-presenter-mode.mjs`；提醒逐条看，「讲述要点不在 3–5 条」「内嵌网页页下方留白」这类是规则不适用。
- 到会场：照 README「上台前接投影的五步」走一遍；先翻一张深色页看投影发不发灰。

## 约定
- 只用 Playwright 自带的 Chromium 测，不要启动本机的 Google Chrome。现场放映用 Chrome。
- 不改 `vendor/` 里的上游模板；要改的都放在 `kit.py` 的组装步骤、`css/`、`js/` 里。
- 截图、视频里有真实当事人、案件、客户信息的，先打码再放。
