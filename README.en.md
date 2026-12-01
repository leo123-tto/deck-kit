# deck-kit: a web slide kit built for giving talks on stage

[中文](README.md)

A lawyer's own slide system for giving talks. Plugging into a projector, playing a video, using a two-button clicker, losing Wi-Fi: each of these broke at least once on stage, and each is now handled and covered by an automated test.

Built on top of [guizang-ppt-skill](https://github.com/op7418/guizang-ppt-skill) by 歸藏 (Swiss-style template and presenter mode). deck-kit adds presenter-controlled video, audio output selection, light/dark alternating layouts, a live background, and a Playwright test suite. Use it as a Claude Code (or other agent) skill, or call it from Python directly.

![Showcase](docs/showcase/01-cover.jpg)

![Presenter remote](docs/showcase/presenter-remote.gif)

More screenshots in [docs/showcase/](docs/showcase/). They come from the author's December 2026 talk using the `graphite-lime` theme; the author's logo has been replaced by the default square.

## Stage problems → what deck-kit does

| On stage | deck-kit |
|---|---|
| With an extended display, pressing play in the presenter view did nothing on the projector | The presenter window is a **remote**: → or Space plays the video full-window on the audience screen; Space pauses, Shift+←/→ seeks 10 s, Esc returns to the slide |
| Both windows played the video, causing echo | **Only the audience window makes sound.** The presenter side never plays; it shows frame-accurate thumbnails |
| Couldn't see playback status while facing the audience | Large status bar under the presenter preview: playing / paused / ended, time, draggable progress, fullscreen state |
| Browsers block cross-window fullscreen and unmuted autoplay | The audience window opens with a "click here to go fullscreen" gate: one click unlocks both; the presenter is warned if it hasn't been clicked |
| Clicker has only two buttons | Press once to play, once more after it ends to advance; extra presses during playback are ignored; never gets stuck |
| Sound came out of the laptop, not the venue speakers | Pick the output device and play a test tone from the presenter view (requires opening via the local server) |
| Every slide looked the same: white background, text | Light/dark alternation, a dozen layouts, screenshot frames, line figures, highlighter, step reveals, live background |
| Unreliable venue Wi-Fi | Fonts and the animation library are local; tested with zero external requests |
| Live web demo inside the deck | Embed a page as a slide; the clicker steps through it and hands control back at either end; presenter clicks are mirrored to the audience screen |

## Quick start

Requires Python 3.8+ and Node.js 18+.

```sh
npm install && npx playwright install chromium
python3 examples/basic/build_deck.py                 # → examples/basic/index.html
node tools/verify.cjs examples/basic/index.html --headless
node tools/verify.cjs examples/basic/index.html --headless --http
```

Open `index.html` directly, or double-click `开讲.command` (macOS; elsewhere run `python3 _tools/serve.py .` in the deck folder) to serve it on localhost, which is what enables audio-output selection. Keys: ←/→ navigate, P presenter mode, S audio output, E toggle background, B blackout.

Write your own deck by copying `examples/basic/`; layouts and helpers are documented in [SKILL.md](SKILL.md) (Chinese). Themes live in `themes/` (`neutral` default, `graphite-lime` example); pass `theme=`, `mark=` and `field_tokens=` to `kit.assemble`.

## Limits

Tested on Chromium/Chrome only. Verified on a real external monitor (2026-12-01, DisplayPort: audience window fills the screen, clicker works, audio routed to the monitor); a venue projector is still to be tested. Automated tests can't make a real window fill a physical screen, so walk through the five steps in the Chinese README before going on stage. The upstream template is vendored unmodified at commit `93d21bf`; set `GUIZANG_PPT_SKILL_DIR` or `DECKKIT_TEMPLATE` to use your own copy.

## License

AGPL-3.0, same as upstream. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Generated `index.html` files contain upstream template code and are distributed under AGPL-3.0 as well.
