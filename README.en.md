# deck-kit

[中文](README.md)

Web slides for teaching, pitching and giving talks. Tell an AI assistant (such as Claude Code) what you want to say and it builds the deck; the things that tend to go wrong on stage (projector, video, clicker, no Wi-Fi) are already taken care of.

![Cover example](docs/showcase/01-cover.jpg)

## What it does

### Control the video on the big screen from your own laptop

![Presenter window remote-controlling the video on the projector](docs/showcase/presenter-remote.gif)

*Left: the presenter view on your laptop. Right: what the audience sees on the projector.*

- Play, pause, seek and exit from your own laptop while the video plays full-window on the big screen. No more opening a separate player and dragging it across.
- Only the big screen makes sound; your side shows a muted thumbnail that follows along, so there is no double audio or echo.
- Your screen shows the video status in large type: playing or paused, the current time, whether it has finished. You know where you are even with your back to the screen.
- When the audience window opens it asks for one click to go full screen; that click also clears the browser's full-screen and autoplay-sound limits. Forget it, and your side warns you in advance.

### Pick the audio output, use a two-button clicker, work offline

- Choose which device plays sound (projector, monitor, venue speakers) right in the presenter view, with a test tone. It remembers the choice for next time. No digging through system settings.
- A clicker with only "previous" and "next" is enough: on a video slide, press once to play, press again after it ends to move on. Extra presses during playback never skip a slide.
- Fonts and animation libraries are bundled, so the folder runs from a USB stick with no network.

### Embed a live web demo as a slide

![A web demo embedded in the deck](docs/showcase/09-demo.jpg)

- The demo page becomes one slide: each clicker press steps through it, and it returns to the deck at the end. Click on your own screen and the big screen follows. No switching windows mid-talk.

### Looks good, not monotonous

| | |
|---|---|
| ![Video slide](docs/showcase/02-video.jpg) | ![Tabs and base](docs/showcase/03-tabs.jpg) |
| ![Pipeline](docs/showcase/04-pipeline.jpg) | ![Two blocks](docs/showcase/05-duo.jpg) |
| ![Light and dark split](docs/showcase/06-split.jpg) | ![Comparison](docs/showcase/07-versus.jpg) |
| ![Quote](docs/showcase/08-quote.jpg) | ![Live background](docs/showcase/live-background.gif) |

- Dark and light slides alternate, a dozen-plus layouts, highlighter emphasis, and content that can build one layer per click.
- A slowly drifting character field in the background that parts around the mouse; press E to turn it off.

## Compared with other options

- **vs. PowerPoint / Keynote**: it's just a web page, so there's nothing to install and it plays on Mac or Windows; you can embed a clickable web demo right in the deck and pick the sound output from the presenter view.
- **vs. other web slide kits**: built around real stage conditions (projector, clicker, offline), with automated checks you can run after every change.
- **No manual layout**: describe the content; the AI handles layout, colors and motion using the built-in rules.
- **One folder to carry**: no install, no login, no internet; any computer with Chrome can play it.
- **Free and open source.**

## How to use

### Let an AI assistant build it

Install once in a terminal (Claude Code as an example):

```sh
git clone https://github.com/leo123-tto/deck-kit ~/.claude/skills/deck-kit
```

Then just ask: "Use deck-kit to make a 20-minute talk about …, put this video on slide 2, and my QR code on the last slide." It produces a folder; double-click `index.html` to open it.

### Before you go on stage

1. **Connect the projector and set displays to "extend"** (not mirror). Open the deck by double-clicking `开讲.command` in the deck folder (Mac; double-clicking `index.html` also works, but then you can't choose the sound output).
2. **Press P on your laptop**: this window becomes the presenter view and an audience window pops up.
3. **Drag the audience window onto the projector screen and click it once**; it fills the screen.
4. **Click "声音" (Sound) at the top, pick the projector or venue speakers, and click "试音" (Test)**; two beeps means it works.
5. **When the top bar reads "投屏 · 已全屏，有声" (audience full-screen, sound ready), start talking.** From then on just use the clicker.

Keys: ← → change slides, Space pauses video, Esc closes video, B blacks out the screen, E turns off the background animation.

> Tested in Chrome, and on a Mac connected to an external monitor; testing on a venue projector is still to come. At the venue, flip to a dark slide first to check projector brightness.

## Customizing

Changing styles, making your own color theme, writing build scripts, running the automated checks: see the [developer notes](docs/developer.md) (Chinese) and [SKILL.md](SKILL.md). Changes are logged in [CHANGELOG](CHANGELOG.md).

## Credits and license

Built on [guizang-ppt-skill](https://github.com/op7418/guizang-ppt-skill) by 歸藏: the Swiss-style template and presenter mode come from it; deck-kit adds video remote control, sound output, layouts, the live background and automated checks. Thanks to 歸藏.

Licensed under AGPL-3.0, same as upstream; see [LICENSE](LICENSE) and [NOTICE](NOTICE). Generated deck files contain upstream template code and are distributed under AGPL-3.0 as well, with attribution in the file header. To share just the content, export a PDF. Fonts Inter and JetBrains Mono are OFL-licensed; the Motion animation library is MIT-licensed.

Showcase screenshots are from the author's December 2026 talk.
