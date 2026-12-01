# deck-kit

[中文](README.md)

Web slides for teaching, pitching and giving talks. Tell an AI assistant (such as Claude Code) what you want to say and it builds the deck; the things that tend to go wrong on stage (projector, video, clicker, no Wi-Fi) are already taken care of.

![Cover example](docs/showcase/01-cover.jpg)

## What it fixes

**Playing video**

![Presenter view remote-controls the video on the projector](docs/showcase/presenter-remote.gif)

*Left: the presenter view on your laptop. Right: what the audience sees on the projector.*

- **You press play on your screen and nothing happens on the big screen**, so you end up dragging a video player over. → The presenter view is a remote: one click on the clicker and the video plays full-screen on the projector; pause, skip and exit from your side.
- **Both screens play at once and you get an echo.** → Only the big screen makes sound; your side shows a small silent preview that follows along.
- **Facing the audience, you can't tell where the video is.** → A large status line on your screen: playing, current time, finished or not.
- **Browsers won't let a page go full-screen or play sound on its own.** → The audience window opens with "click here to go full-screen"; one click solves both. If you forget, your screen warns you beforehand.

**Sound, clicker, network**

- **Sound comes out of the laptop instead of the projector or venue speakers.** → Pick the output device right in the presenter view, with a test tone; it remembers the device next time.
- **The clicker only has "previous" and "next".** → On a video slide, press once to play and once more after it ends to move on; extra presses during playback don't skip ahead or get stuck.
- **Flaky or no venue Wi-Fi.** → Fonts and animations are stored locally; copy the folder to a USB stick and it plays offline.

**Live web demos**

![A web demo embedded in the deck](docs/showcase/09-demo.jpg)

- **Switching out of the slides to click through a website mid-talk is clumsy.** → The page becomes a slide; each clicker press advances one step, and at the end it hands back to the slides. What you click on your screen is mirrored on the big screen.

**Looking monotonous**

| | |
|---|---|
| ![Video slide](docs/showcase/02-video.jpg) | ![Categories and base](docs/showcase/03-tabs.jpg) |
| ![Pipeline](docs/showcase/04-pipeline.jpg) | ![Two panels](docs/showcase/05-duo.jpg) |
| ![Light/dark split](docs/showcase/06-split.jpg) | ![Comparison](docs/showcase/07-versus.jpg) |
| ![Quote](docs/showcase/08-quote.jpg) | ![Live background](docs/showcase/live-background.gif) |

- **White background, black text, every slide the same.** → Dark and light slides alternate, a dozen layouts, highlighter marks, content that appears one layer per click, and a slowly drifting character background that parts around the mouse (one key turns it off).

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
