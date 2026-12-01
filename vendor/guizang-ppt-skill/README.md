# 上游模板（原样随附）

- 文件：`template-swiss.html`
- 来源：https://github.com/op7418/guizang-ppt-skill ，作者 歸藏
- 版本：commit `93d21bf4a73a851907a6eb00acbf30618236667a`（2026-10-30），`assets/template-swiss.html`，未作任何修改（SHA-1 `aa8bc4ec81f0a798f13e19c3a33446770533699e`）
- 许可：AGPL-3.0，原文见同目录 `LICENSE`

为什么随附而不是让你另装：`kit.py` 按模板里的几个固定位置拼装（`<div id="deck">`、`<div id="nav">`、讲稿备注脚本、字体和动效的加载段），上游改了这些位置就会拼不上。随附一份锁定版本，`verify.cjs` 全过的就是这一份。

想换成自己另装的上游：设 `GUIZANG_PPT_SKILL_DIR=<guizang-ppt-skill 目录>` 或 `DECKKIT_TEMPLATE=<template-swiss.html 路径>`，换完跑一遍 `tools/verify.cjs`。
