# deck-kit：给上台讲课用的网页幻灯底版

[English](README.en.md)

一个律师自己讲课用的 PPT 系统。接投影、放视频、翻页笔、断网，这几件上台时最容易出岔子的事，都按现场遇到的问题一条条做过、实测过。

基于归藏的 [guizang-ppt-skill](https://github.com/op7418/guizang-ppt-skill)（瑞士风模板和演讲者模式），在它外面加了视频遥控、声音输出、深浅交替的版式、动态背景和一套实测脚本。可以当 Claude Code 等 Agent 的技能装，也可以直接用 Python 生成。

| | |
|---|---|
| ![封面](docs/showcase/01-cover.jpg) | ![视频页](docs/showcase/02-video.jpg) |
| ![分类夹和底座](docs/showcase/03-tabs.jpg) | ![流水线](docs/showcase/04-pipeline.jpg) |
| ![两块并排](docs/showcase/05-duo.jpg) | ![左浅右深](docs/showcase/06-split.jpg) |
| ![对照](docs/showcase/07-versus.jpg) | ![金句](docs/showcase/08-quote.jpg) |

**演讲者窗口遥控投屏上的视频**（左：自己电脑上的演讲者视图，右：投影上的观众窗口）

![视频遥控](docs/showcase/presenter-remote.gif)

**动态背景**（字符场，鼠标经过把字推开）

![动态背景](docs/showcase/live-background.gif)

> 截图来自作者 2026 年 12 月的一场分享（石墨荧绿主题），作者个人标志已换成默认的小方块。仓库默认是中性主题，见下文「主题」。

## 现场问题 → 怎么解决

| 现场遇到的事 | 现在怎么做 |
|---|---|
| 接了投影、屏幕设成「扩展」，在演讲者视图里点视频播放，投影上的视频不动，只好另开播放器拖过去放 | 演讲者窗口是**遥控器**：到视频页按 → 或空格，投屏窗口铺满播放；空格暂停，Shift+←/→ 退进 10 秒，Esc 收起回到幻灯 |
| 两边的视频一起播，声音叠在一起有回声 | **只有投屏窗口出声**。演讲者这边的视频从不播放，只按投屏报回来的时间跳帧当缩略画面 |
| 站在大屏前不会回头看，不知道视频放到哪了 | 演讲者窗口的预览下方有一条大字状态：正在播放 / 已暂停 / 已播完、时间、可拖的进度条、投屏是不是全屏 |
| 浏览器不让别的窗口替投屏窗口进全屏，带声音的视频也要先有一次点击才肯放 | 投屏窗口一打开就是一层「点这里进入全屏」，点一下同时解决全屏和声音；没点过的话，演讲者这边提前提示「还没点过，放不出声音」 |
| 翻页笔只有前后两个键 | 到视频页按一下播，播完再按一下翻到下一页；播放中多按一下不会跳页；投屏没反应时再按一下照常翻页，不会卡死 |
| 声音从笔记本喇叭出来，不从会场音箱出 | 演讲者视图顶上选声音输出设备，带「试音」，选择会记住（要用本地服务的方式打开，见下文「两种打开方式」） |
| 全是白底和字，每页长得差不多 | 深浅交替、十几种版式、真截图位、线条小图、荧光笔、分步出现、动态背景 |
| 会场 Wi-Fi 不稳 | 字体、动画库全在本地，生成的文件夹整个拷走就能放；实测断网外部请求 0 |
| 想在幻灯里现场点一个网页演示 | 互动网页嵌成一页，翻页笔一下点一步，走到头自动交回幻灯翻页；演讲者在自己屏幕上点，投屏同步 |

## 快速开始

要有 Python 3.8+ 和 Node.js 18+。

```sh
git clone <本仓库> deck-kit && cd deck-kit
npm install                          # 只装 Playwright，给检查脚本用
npx playwright install chromium      # Playwright 自带的 Chromium，不用本机的 Chrome
python3 examples/basic/build_deck.py # 生成示例：examples/basic/index.html
```

双击 `examples/basic/index.html` 就能放：← → 翻页，P 进演讲者模式（会弹出投屏窗口），S 选声音，E 关动态背景，B 黑屏。

检查（约 3 分钟，开无界面浏览器跑一遍真实操作）：

```sh
node tools/verify.cjs examples/basic/index.html --headless          # 直接双击打开的方式
node tools/verify.cjs examples/basic/index.html --headless --http   # 本地服务打开的方式
```

去掉 `--headless` 会开窗口跑，多测两段：投屏窗口真的进全屏、选声音输出设备（要本机有两个以上输出设备）。

换示例主题看看：`python3 examples/basic/build_deck.py --theme graphite-lime`。

## 起一套自己的

1. 把 `examples/basic/` 整个复制出去，比如 `~/talks/2027-03-某某/`。
2. 改 `build_deck.py`：`sys.path` 那一行指到 deck-kit 所在的目录；`DECK`（页眉上的场次名）、每页的 `slides.append(slide(...))`、底下的 `notes`（讲稿备注，`id` 和页面一一对应）。
3. `python3 build_deck.py` 生成 `index.html`，跑 `verify.cjs`，逐页截图看一遍：`node <deck-kit>/tools/shots.cjs index.html 截图目录`。
4. 要发讲义：`node <deck-kit>/tools/pdf_notes.cjs index.html 截图目录 讲义.pdf`（每页上图下讲稿备注）。

页面怎么写、有哪些版式和零件，见 [SKILL.md](SKILL.md)。

## 两种打开方式

- **直接双击 `index.html`**：什么都不用起，功能都在，唯独选不了声音输出设备（浏览器不给 `file://` 页面看设备列表）。
- **双击 `开讲.command`**（macOS；别的系统在幻灯目录下跑 `python3 _tools/serve.py .`）：起一个只在本机的小服务打开，能在演讲者视图里选声音从哪出。断网可用，关掉终端窗口就停。

上台前接投影的五步：

1. 接上投影，屏幕设成「扩展」（不是镜像）。
2. 在自己电脑上按 P：这个窗口变成演讲者视图，同时弹出投屏窗口。
3. 把投屏窗口拖到投影那块屏上，在它上面点一下（「点这里进入全屏」）。
4. 点顶上的「声音」，选投影或会场音箱，点「试音」。
5. 看顶上那一排是「投屏 · 已全屏，有声」，就可以开讲。之后只管按翻页笔。

## 主题

一个主题就是一个只写 `--kp-*` 颜色和字体令牌的 CSS 文件，版式不跟着变。

- `themes/neutral.css`（默认）：石板灰 + 琥珀。
- `themes/graphite-lime.css`（示例）：作者自己讲课用的「石墨荧绿」，只有色值和字体回落链，不带标志。

自己做一套：复制一份改色值，`kit.assemble(..., theme="路径/你的.css")`。要放自己的标志：`kit.assemble(..., mark=("浅色页用.svg", "深色页用.svg"))`；不给就是一个强调色小方块。动态背景里飘的字也能换：`field_tokens=["§", "第", "条", "{", "}"]`。

### 这套视觉是怎么定的（以石墨荧绿为例）

第一版全是白底黑字，作者自己的评价是「太单调了」。改的时候定了这几条，换主题也照样适用：

- **明暗交替**：封面、视频、金句、截图 / 演示、转折页用深色；讲解页、名单、二维码、答问用浅色；连着不超过两页同色。一页也可以左浅右深、整页出血。投影机暗、会场灯亮时深色页会发灰，到场先翻一张深色页看一眼，不行就把那页改成 `dark=False`。
- **荧光笔**：管文字重点，只涂字的下半截，一页最多一处，翻到这页时最后从左往右刷出来。浅底上用亮色，深底上换成压暗的同色系，不然刺眼。
- **方点**：管结束和分隔，放在一句话的句尾、小标题前。
- **侧光点阵**：原来是品牌图上一片从光源方向淡出的点阵，在幻灯里并进了动态背景，成了最远的一层；再往前是缓慢漂移的小字符和稀疏的大字符，每十秒一道亮波扫过。一句话的页给满，讲解页只放在没字的一边，内容满的页不要。
- **强调色只做四件事**：标志、荧光笔、方点、每页最多一块强调块（放「这一页的答案」）。浅底上不用亮强调色写字（荧绿在浅底上对比度只有 1.28:1），浅底的强调字换成同色系的深色。
- **字体只写名字和回落链**，不打包商业字体：标题兰亭黑 600（Mac 自带），没有就依次落到思源黑体、Noto Sans CJK、苹方、微软雅黑；数字用 Avenir Next Condensed，落到 DIN Alternate、Arial Narrow。拉丁字母随附 Inter 和 JetBrains Mono（OFL）。
- **字号按后排看得清定**：按 1920 宽，页标题 75px、卡片标题 58px、正文 39–44px；一页只讲一件事，不放多余的标签和说明文字。

## 当成 Agent 技能装

把整个仓库放进 Agent 的技能目录即可，例如 Claude Code：

```sh
git clone <本仓库> ~/.claude/skills/deck-kit
cd ~/.claude/skills/deck-kit && npm install && npx playwright install chromium
```

Agent 读 [SKILL.md](SKILL.md) 就知道什么时候用、怎么起一套、上台前查什么。

## 里面有什么

| 路径 | 管什么 |
|---|---|
| `kit.py` | 零件函数（`slide` `chrome` `head` `pen` `video` `shot` `demo` …）和组装：模板头 + 幻灯 + 模板尾，注入样式和脚本，外链全换成本地 |
| `themes/` | 主题令牌 |
| `css/deck.css` | 版式、点缀、入场和分步 |
| `css/video.css` | 视频铺满层、全屏遮罩、演讲者状态面板、声音面板 |
| `js/` | `core` 认窗口和两窗口通信 · `video` 视频遥控 · `audio` 声音输出 · `steps` 分步 · `enter` 入场 · `field` 动态背景 · `demo` 内嵌网页 |
| `assets/` | Inter、JetBrains Mono、Motion 动画库、`demo-bridge.js`（嵌入网页那一侧用） |
| `vendor/guizang-ppt-skill/` | 上游模板 `template-swiss.html`，原样随附，锁定版本 |
| `tools/` | `verify` 实测 · `shots` 逐页截图 · `pdf_notes` 带备注的 PDF · `perf` 背景性能 · `textdiff` 两稿内容对照 · `serve.py` 本地服务 |
| `examples/basic/` | 8 页虚构示例，各版式和功能都用了一遍 |

## 依赖和边界

- **模板**：默认用随附的 `vendor/` 副本（上游 commit `93d21bf`，未改动）。想用自己另装的 guizang-ppt-skill：设 `GUIZANG_PPT_SKILL_DIR=<它的目录>`，或 `DECKKIT_TEMPLATE=<template-swiss.html 路径>`。上游改了演讲者模式的结构（`#ppt-presenter`、`.ppt-stage-card`、`#ppt-sync`、`body.ppt-audience` 这些名字）时这里要跟着改，跑一遍 `verify.cjs` 就知道。
- **Playwright**：只有检查脚本用，生成和放映不需要。默认找仓库 `npm install` 装的那份，也可以设 `PLAYWRIGHT_DIR` 指到别处的 `node_modules/playwright`。
- **ffmpeg**（可选）：有就自动给视频抽一帧当封面，没有就不要封面。
- **浏览器**：只在 Chromium / Chrome 上实测过。现场请用 Chrome，Safari 没测。
- **真机实测**：外接显示器已实测（2026-12-01，MacBook 接 DisplayPort 显示器：投屏窗口铺满、翻页笔可用、声音切到外接屏正常出声，见 CHANGELOG）；会场投影待补。自动化测试里浏览器只在页面层面进全屏，到会场仍请上台前走一遍上面的五步。
- **本地服务**固定用 17865 端口：换端口等于换了一个「网站」，浏览器会重新问麦克风权限（只为读设备名字，不录音）、上次选的声音设备也要重选。

## 许可

AGPL-3.0，和上游一致，见 [LICENSE](LICENSE) 和 [NOTICE](NOTICE)。生成的 `index.html` 里带着上游模板的代码，同样按 AGPL-3.0 分发；文件头部写明了出处，字体和动画库的许可会随 `assets/licenses/` 一起拷过去。只想给别人看内容，导出 PDF 发即可。

改动记录见 [CHANGELOG.md](CHANGELOG.md)。
