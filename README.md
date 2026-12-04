# LastTabz

A browser extension that gives you a menu of your previous tabs in the order you
last used them, so you never lose track of the tab you were just on.

## About this fork

This is a maintained fork of **Last Tabs** / "LasTabZ" by Sam Larison
([qufighter](https://github.com/qufighter)), forked from
[qufighter/LastTabz](https://github.com/qufighter/LastTabz) (version 0.0.4.10 plus
his later fixes on `master`).

The original is no longer maintained. It was a Manifest V2 extension and has been
removed from the Chrome Web Store, so the original listing
(ID `ehdbaonmnanalnmmlkgdnkkcdlppjhhc`) is dead:

> ~~https://chrome.google.com/extensions/detail/ehdbaonmnanalnmmlkgdnkkcdlppjhhc~~

Changes in this fork:

- **0.0.5** – bug fixes to the original Manifest V2 code: history corruption when
  closing tabs, missing history after startup, wrong or missing thumbnails, console
  errors, popup errors. Renamed to LastTabz.
- **0.0.6** – ported to Manifest V3 (service worker, `chrome.action`,
  `chrome.scripting`, settings and history kept in `chrome.storage`), so it runs on
  browsers that have dropped Manifest V2.

All credit for the original extension goes to Sam Larison; this fork is not
affiliated with or endorsed by him. The bundled `Cr_min.js` helper is his
[Cr.js](https://github.com/qufighter/Cr).

## Features

- Toolbar menu listing the tabs of the current window, most recently used first
- Closing the current tab returns you to the tab you used last, rather than its
  neighbour (can be turned off)
- Keyboard shortcuts to jump one, two or three tabs back (`Alt+Shift+1` / `2` / `3`
  by default, change them at `chrome://extensions/shortcuts`)
- Search open tabs by title and URL, or sort them by title, domain or tab order
- Close tabs from the menu; middle-click and drag to close several at once
- Optional page thumbnails in the menu
- Optional mode where clicking the toolbar button simply goes back one tab

## Installation

There is no store listing, so load it unpacked:

1. Download or clone this repository.
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Click **Load unpacked** and select the repository folder.

Requires a Chromium-based browser, version 102 or newer. For a browser that still
needs the Manifest V2 build, use the `master` branch (0.0.5).

Settings saved by the Manifest V2 version are carried over the first time the menu
or the options page is opened.
