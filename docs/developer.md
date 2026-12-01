# deck-kit 开发者说明

给要自己改代码、写生成脚本、做主题的人看。只想用的话，看 [README](../README.md) 就够了。

## 快速开始

要有 Python 3.8+ 和 Node.js 18+。

```sh
git clone https://github.com/leo123-tto/deck-kit deck-kit && cd deck-kit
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

页面怎么写、有哪些版式和零件，见 [SKILL.md](../SKILL.md)。

## 两种打开方式

- **直接双击 `index.html`**：什么都不用起，功能都在，唯独选不了声音输出设备（浏览器不给 `file://` 页面看设备列表）。
- **双击 `开讲.command`**（macOS；别的系统在幻灯目录下跑 `python3 _tools/serve.py .`）：起一个只在本机的小服务打开，能在演讲者视图里选声音从哪出。断网可用，关掉终端窗口就停。

上台前接投影的五步见 [README](../README.md#上台前怎么操作)。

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
git clone https://github.com/leo123-tto/deck-kit ~/.claude/skills/deck-kit
cd ~/.claude/skills/deck-kit && npm install && npx playwright install chromium
```

Agent 读 [SKILL.md](../SKILL.md) 就知道什么时候用、怎么起一套、上台前查什么。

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
- **真机实测**：外接显示器已实测（2026-12-01，MacBook 接 DisplayPort 显示器：投屏窗口铺满、翻页笔可用、声音切到外接屏正常出声，见 [CHANGELOG](../CHANGELOG.md)）；会场投影待补。自动化测试里浏览器只在页面层面进全屏，到会场仍请上台前走一遍 README 里的五步。
- **本地服务**固定用 17865 端口：换端口等于换了一个「网站」，浏览器会重新问麦克风权限（只为读设备名字，不录音）、上次选的声音设备也要重选。

## 许可

见 [README](../README.md#致谢和许可)、[LICENSE](../LICENSE)、[NOTICE](../NOTICE)。
