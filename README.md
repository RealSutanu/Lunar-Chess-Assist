# Lunar Chess Assist Lite

[![Version](https://img.shields.io/badge/version-v40.1.0-blue)](#versioning)
[![Platform](https://img.shields.io/badge/platform-browser-lightgrey)](#requirements)
[![License](https://img.shields.io/badge/license-see%20notices-green)](#license)

> **See the next move by moonlight.** Lunar Chess Assist is a browser-based chess analysis companion. It shows a chessboard, generates candidate moves with selectable engines, grades moves, provides opening books and repertoire tools, and offers visual themes, presets, and a configuration system for saving your setup.

---

## Table of Contents

1. [Overview](#overview)
2. [Requirements and Installation](#requirements-and-installation)
3. [How the App Is Organized](#how-the-app-is-organized)
4. [Tab Reference](#tab-reference)
   - [Greetings](#greetings)
   - [Settings](#settings)
   - [Config](#config)
   - [Openings](#openings)
   - [Ultra Bullet](#ultra-bullet)
   - [Themes](#themes)
   - [Presets](#presets)
   - [Music](#music)
   - [Info](#info)
5. [Engines Explained](#engines-explained)
6. [Settings Persistence and Configuration Files](#settings-persistence-and-configuration-files)
7. [Recommended Setups](#recommended-setups)
8. [Troubleshooting](#troubleshooting)
9. [Frequently Asked Questions](#frequently-asked-questions)
10. [Project Structure](#project-structure)
11. [Versioning and Changelog](#versioning-and-changelog)
12. [Credits and Third-Party Components](#credits-and-third-party-components)
13. [License](#license)
14. [Responsible Use](#responsible-use)

---

## Overview

Lunar Chess Assist is a static web application. It consists of HTML, CSS, and JavaScript files that run entirely in your browser. There is no backend server, and the app does not require an account.

Its main purpose is to help you **study and analyze chess**. You can see what a strong engine would play in a position, understand why a move is good or bad, prepare opening repertoires, and practice with different playing styles. The app is organized into nine tabs, each of which controls one area of behavior.

Key ideas to understand before you start:

- **Engines** generate candidate moves and scores. The engine you choose determines the strength and character of the suggestions.
- **Hints and arrows** are a visual layer on top of the board. They show candidates but do not change the position.
- **Configuration** is everything you set. It can be saved, exported, and loaded as a single block of text.
- **Local processing** means engine computation and opening lookup happen on your device.

---

## Requirements and Installation

### Requirements

- A modern browser: Chrome, Edge, Firefox, or Safari (current versions)
- JavaScript enabled
- Internet access for Google Fonts and external links (the core app works offline once loaded, but fonts may fall back)
- Enough memory for the engine you choose. Neural engines such as Maia 3 and the Ovum engines need more memory than classical engines

### Installation

No build step is required.

1. Download or clone the project folder so that `index.html` sits alongside its supporting folders (`chessboard/`, `../lib/`, `../utils/`, `../ovum/`).
2. Open `index.html` directly in a browser, or serve the folder with a static server.

For a local server, use any of these:

```bash
# Python 3
python -m http.server 8000

# Node.js (if installed)
npx serve .
```

Then open `http://localhost:8000` in your browser.

> **Note:** Because the app loads several local files, opening it through a local server is more reliable than opening the file directly. If the board or engines do not load, try the server method first.

---

## How the App Is Organized

### The Tab Bar

The nine tabs sit at the top of the page. Clicking a tab shows its panel and hides the others. The active tab is highlighted. Your place is preserved while you switch tabs, so changing a setting in one tab and moving to another does not reset it.

### The Version Badge and Festive Toggle

The top-right corner shows the app version (`v40.1.0`). Next to it, the **Festive** button toggles the Christmas theme on or off immediately. The same option also lives in the Themes tab.

### Setting Controls

Most settings use one of four control types:

| Control | How to use it | Typical use |
|---------|---------------|-------------|
| **Toggle** | Click the switch to turn it on or off | Enabling a feature |
| **Slider** | Drag, or click and use arrow keys | Numeric ranges such as depth or thickness |
| **Dropdown** | Click and choose an option | Choosing one item from a list |
| **Text field or textarea** | Type or paste | Names, numbers, and UCI lines |

Many toggles show their current state in their label. For example, `Show Evaluation Bar (OFF)` changes to `(ON)` when enabled.

Slider values appear as a badge beside the label, so you can read the exact number without guessing.

### Panels and Sections

Each tab is divided into sections with headings such as **Coach**, **Engine**, **Display**, and **Automation**. Sections make long tabs easier to scan.

---

## Tab Reference

### Greetings

The Greetings tab is the first screen you see. It has no controls that change chess behavior.

**What it shows**

- The title **Lunar Chess Assist Lite** and the tagline *See The Next Move By Moonlight*.
- An animated night scene. Stars twinkle at slightly different rates. The moon has a soft glow. Chess pieces slide into place when the page loads, and snow drifts across a foreground hill.

**How it works**

The animation is pure visual styling. It runs continuously and does not consume engine resources. If you find it distracting or slow on an older device, switching to another tab stops nothing, but you can disable the festive effects in the Themes tab, which reduces the snow overlay.

---

### Settings

Settings is the largest tab. It contains the coach, the evaluation bar, the engine, display options, and automation. Changes take effect immediately.

#### Coach

The coach is a voice persona that comments on positions. You choose one from the **Celebrity** dropdown, which lists Levy, Magnus, Hikaru, Anna, Canty, Vishy, Tania, Danny, Botez, and Ben, all in English. Choosing **None** turns coaching off.

When a coach is selected, the avatar, name, and language line update to show the chosen persona, and a set of coach sub-settings appears.

| Sub-setting | Control | Default | What it does |
|-------------|---------|---------|--------------|
| **Coach Depth** | Slider, 1–15 | 10 | Search depth used for the coach's analysis. Higher depth means deeper but slower analysis. |
| **Move Classification** | Toggle | Off | When on, each move you make is labeled with a quality grade. |
| **Accuracy + Elo** | Toggle | Off | When on, shows an accuracy percentage and an estimated strength for your recent moves. |
| **Coach Voice** | Toggle | Off | When on, comments are spoken aloud using your device's text-to-speech. |

**Move Classification grades.** The grades used by the app are: Brilliant, Great Find, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder, and Forced. In general chess terms, a *Best* move matches the top engine choice; an *Inaccuracy* loses a small amount of evaluation; a *Mistake* loses more; and a *Blunder* loses a decisive amount. *Book* means the move appears in the opening book you selected. *Forced* means only one move keeps the position acceptable.

#### Move Hints to Show

This is a set of checkboxes, each with a colored icon, that controls which move categories are highlighted on the board. You can select any combination. A highlighted category means the board will mark moves in that category when they appear as candidates.

Use this to reduce clutter. For example, enabling only **Best**, **Mistake**, and **Blunder** lets you focus on the moves that matter most during review.

#### Hint Preview

A dropdown that filters hints by tactical theme:

- **None:** No preview filter.
- **Mate:** Mating patterns.
- **Free Piece:** Positions where a piece can be won.
- **Equal Trade:** Exchanges that keep material balanced.
- **Pin:** Pins against pieces.
- **Material Won:** Lines that gain material.
- **All Tags:** Every theme.

The preview changes which hints appear. It does not change the move the engine would choose.

#### Evaluation Bar

A vertical bar beside the board showing the engine's assessment of the position, with the advantage shifting toward whichever side is ahead.

| Control | Default | What it does |
|---------|---------|--------------|
| **Show Evaluation Bar** | Off | Turns the bar on or off. |
| **Depth** | 5 | Search depth for the bar. Lower values update faster; higher values are more accurate. |

#### Engine

The engine dropdown selects which engine produces candidate moves. Choosing **None** disables candidate generation, so arrows and hints will not appear. See [Engines Explained](#engines-explained) for detail on each option.

Below the dropdown sit the engine controls:

| Control | Range | Default | What it does |
|---------|-------|---------|--------------|
| **ELO** | Slider | 3500 | Target strength for engines that support strength limits. Lower values make the engine play more loosely. |
| **Move To Go** | Slider | 20 | An estimate of how many moves remain, used by the engine for time planning. |
| **Depth** | Slider, 1–15 | 10 | How far ahead the engine searches. |
| **Style** | Dropdown | Default | Biases candidate choice toward a playing character: Aggressive, Defensive, Active, Positional, Endgame, or Human. Default uses the engine's own evaluation. |

Changing the depth or ELO changes how the engine reasons. A deeper search usually finds better moves but takes longer to return results.

#### Display

The Display section controls how candidate moves appear on the board.

**Lines.** A slider from 2 to 5 sets how many candidate moves are drawn. Each line is one arrow, ordered from best to weakest. With 2 lines, you see the top two candidates only. With 5, you see the full range.

**Arrow Colors.** Five color pickers assign a color to each rank. By default, the best move is blue, then green, yellow, orange, and red. You can change any of them to match your preferred scheme, for example to suit color vision differences.

**Hide Arrow.** Turns all arrows off without disabling the engine. Useful when you want analysis running in the background but prefer to find moves yourself.

**Arrow appearance.** These controls change how arrows are drawn:

- **Thickness (3–16):** The width of each arrow stroke.
- **Opacity (25–100%):** How transparent the arrows are. Lower values let you see pieces beneath them.
- **Arrow Style:** Solid, Dashed, Dotted, Outline, or Glow.
- **Arrow Head:** Classic, Sharp, or Minimal.
- **Eval Badges:** When on, each arrow carries a small label showing the engine score.

A preview strip above these controls redraws live as you adjust them, so you can see the effect before returning to the board.

#### Automation

Automation controls what happens without you pressing buttons on the board.

| Control | Default | What it does |
|---------|---------|--------------|
| **Auto Move** | Off | When on, the app plays a move automatically. |
| **Auto Puzzles** | Off | When on, the app advances through puzzles on its own. |
| **Auto Start Game** | Off | When on, starts the next game automatically. |
| **Auto Move Filter** | Set per candidate | A list of candidate moves, each with a percentage weight. A total is shown; **Equal** distributes weight evenly and **Normalize** scales the weights to total 100%. |
| **Auto Move Delay** | 100–20000 ms | A dual-handle range setting the minimum and maximum wait before a move is played. |

**Reset your setting** restores every value in the Settings tab to its default.

> These automation features are used most sensibly for practice, analysis, and unrated play. See [Responsible Use](#responsible-use).

#### Lines: Pre-Analysis and Move Filter

Two additional sections control how candidate lists are built.

- **Pre Analyze** grades candidate moves on the board before you choose, and marks book moves. Turn it on when you want a full picture of the position; turn it off for faster response.
- **Mate Premove Alert** shows a banner when the engine finds a forced mate, so you notice it even if you are looking elsewhere.
- **Ignore !! & !** skips Brilliant and Great candidates from the list. This keeps the list closer to ordinary, natural-looking moves, which is useful when you are studying typical play rather than tactical fireworks.

#### Playstyle

The Playstyle section adjusts which of several engine-approved moves are preferred. Your engine and its strength stay the same.

- **Brilliancy Force (!!):** When an automatic engine is selected, this favors tactical brilliant candidates.
- **Playstyle dropdown:** Choose Engine's own style, Magnus Carlsen, Hikaru Nakamura, Bobby Fischer, Ding Liren, Mikhail Tal, or Garry Kasparov. The option reorders moves that the engine rates close to each other. It does not make the engine stronger or weaker.

For example, selecting **Tal** favors sharp, attacking options when several moves are nearly equal in value. Selecting **Carlsen** favors solid, technically precise options in the same situation.

#### Tempo

Tempo keeps automatic move timing inside your time budget.

- **Tempo dropdown:** Choose **Auto-detect**, a standard time control (1+0, 1+1, 2+1, 3+0, 3+2, 5+0, 5+3, 10+0, 10+5, or 15+10), or **Custom**.
- **Custom fields:** When Custom is selected, enter an initial time in seconds (15–86400, default 180) and an increment in seconds (0–600, default 0).
- **Auto-detect** reads the clock from the board when it is available. If it cannot find a clock, it falls back to a safe default.

A status line beneath the tempo settings reports whether the configuration is valid.

---

### Config

The Config tab turns your entire configuration into text you can save, share, or restore.

**Load Config.** Paste a configuration block into the input area, or choose a file, then click **Load Config**. A feedback message appears next to the button. If the text is not valid, the message says so, and your current settings remain unchanged.

**Export Config.** Click **Export Config** to produce the current configuration in the output box below. The output is plain text, so you can read it or edit it in any text editor.

**Copy to Clipboard.** Copies the exported configuration so you can paste it elsewhere.

A practical workflow: set up your preferred engine, display, and tempo; export; save the text in a file; and reload it later or on another device.

---

### Openings

The Openings tab controls the opening book and your personal repertoire.

#### Opening Book

An **opening book** is a database of known opening moves, built from strong games. When the book has a line for the current position, the app can suggest those moves.

- **Search opening books:** A text field that filters the dropdown as you type.
- **Opening Book dropdown:** Choose one book. The list has two groups:
  - **Style books** teach a type of opening, such as Aggressive, Gambit, Positional, Trapper, or Winger.
  - **Player books** reflect the openings played by a specific player, such as Carlsen, Fischer, Kasparov, Judit Polgar, or Naroditsky. Some players appear more than once because multiple variants are included.
- **Opening Moves (0–10):** How many moves at the start of the game the book is followed. At 0, the book is not used. At 10, the book guides the first ten moves before the engine takes over.

A book only applies when the current position appears in it. If you leave the book on a style that the opening does not match, the engine will take over sooner.

#### Repertoire

A **repertoire** is a set of lines you personally play. Repertoires are stored as lists of UCI moves, one variation per line.

**UCI notation** writes each move as the starting square followed by the destination square. For example, `e2e4` moves the piece on e2 to e4, and `g1f3` moves the knight from g1 to f3. A line is a sequence of such moves separated by spaces:

```
e2e4 e7e5 g1f3 b8c6
```

Steps to set up a repertoire:

1. Turn on **Use my repertoire first**. When this is on, your lines take priority over the opening book and engine suggestions where they apply.
2. Enter your White lines in **White repertoire (UCI lines)**, one per line.
3. Enter your Black lines in **Black repertoire (UCI lines)**, one per line.
4. Click **Validate**. The app checks every move for legality. Illegal moves are reported with their line number.
5. Click **Save** to store the repertoire.

The status line below reports the result of each action. Validation does not save; saving validates first, so an invalid line is never stored.

---

### Ultra Bullet

Ultra Bullet is a mode for very fast time controls, where the engine must respond in well under a second. The summary line at the top describes the current setup, for example: `Standby · Patricia Auto · 0.20–0.60s · Skill 12 · Premove Balanced`.

#### Core

- **Ultra Bullet Mode:** Master switch. When off, the rest of this tab has no effect.
- **Engine:** Choose Patricia Auto, Komodo Auto, Stockfish 19, or Torch. Automatic engines adjust their strength during play; Stockfish 19 and Torch use fixed behavior.

#### Timing and Strength

- **Thinking Time:** A dual-handle range from 0.2 to 0.9 seconds, in 50 ms steps. The minimum and maximum set the window in which the engine responds. The default is 0.2–0.6 seconds.
- **Skill Level:** A slider from 1 (weakest) to 20 (strongest). The default is 12, labeled Intermediate.

Shorter thinking times leave less room for deep search. Higher skill generally produces stronger moves but can reduce the time available within the window.

#### Premove System

A **premove** is a move entered before your opponent has moved. The app can queue a premove and play it when it becomes legal.

- **Fast Premove:** Enabled by default. Turn it off to disable premove queuing entirely.
- **Premove Keybind:** When enabled, pressing a key queues a premove. The default key is `Q`. To change it, click the key button and press the new key.
- **Premove Behavior:** A slider from 0% to 100%. Lower values are more conservative: the engine score must support a premove before it is queued. Higher values queue more readily. The default is 50%, labeled Balanced.

#### Skill Profile

Four sliders describe the engine's relative emphasis:

| Setting | Default | Meaning |
|---------|---------|---------|
| Tactical Skills | 80% | Emphasis on short, forcing combinations |
| Mating Skills | 85% | Emphasis on finding checkmate |
| Endgame Skills | 75% | Emphasis on technical endgame play |
| Humanization | 35% | Variety among near-equal candidates while still favoring the top move |

**Reset Ultra Bullet Settings** restores every value on this tab.

---

### Themes

The Themes tab changes appearance and display. It does not change how chess is analyzed or played.

#### Player Privacy

**Hide Player Names and Avatars** blurs the names and pictures of players on your screen. This affects only your own view. It does not change anything for other people.

#### Fake Title

**Title next to your name** adds a title label (None, GM, IM, FM, WGM, WIM, or WFM) beside your name in your own view. This is visual only, and only you see it.

#### Elo Modifier

**Elo Modifier** changes the Elo number displayed for players in your own view when it is on. **Elo Value** sets the number shown, from 0 to 9999, with a default of 2000.

#### Theme

- **Theme preset:** Christmas, Midnight, Aurora, or Mono. Each preset changes colors across the interface. The choice does not affect chess behavior.
- **Zincer · accuracy cap:** A display option. When enabled, a slider sets a ceiling for the accuracy percentage shown, with a range from 55% and a default of 88%.
- **Christmas Theme:** Adds festive hats, snowfall, and holiday accents. The same switch is available as the **Festive** button in the top bar.

---

### Presets

Presets load a complete configuration in one click. Choosing a preset sets every relevant control at once and shows a confirmation toast at the bottom of the screen.

Presets are grouped into two headings:

- **Bullet:** Configurations for fast games with short thinking time.
- **Blitz:** Configurations for quick games with somewhat more time per move.

Each preset appears as a card in the grid under its heading. Use presets as a starting point, then adjust individual settings. Loading a preset replaces the settings it covers, so export your current configuration first if you want to keep it.

---

### Music

The Music tab is a search launcher. It opens a search in a new browser tab on the music service you choose. It does not sign you in, does not request playback permission, and does not track listening.

- **Featured track card:** Shows the featured song, *Illegals In My Yard*, and a play button that opens a search for it.
- **Search box:** Type any song, artist, or album.
- **Destinations:** Spotify, YouTube Music, or Web. Each opens the search on that service.
- **Quick picks:** Three shortcut searches: the featured track, a Christmas playlist, and a Lunar Assist soundtrack search.

---

### Info

The Info tab collects attribution and community links.

- **Music:** Switches to the Music tab.
- **Discord, YouTube, and GitHub:** External links to the community server, the creator's channel, and the original source repository.
- **Ovum Gen 2 Engines:** An attribution block identifying the five local engines (Orvath, Zerath, Vaelthor, Eryndor, and Drawfish) and their community Discord.
- **Notice, source, and licenses:** A collapsible section containing the engine notice, source details, and links to the bundled license files.

---

## Engines Explained

The engine dropdown in Settings → Engine lists the following options.

| Engine | Type | Strength | Best for |
|--------|------|----------|----------|
| **None** | — | — | Turning off candidate generation |
| **Komodo (3500)** | Classical search | ELO 3500 | Strong, precise suggestions for study |
| **Maia 3 (2600)** | Neural, human-like | ELO 2600 | Suggestions resembling typical human play |
| **Komodo Auto** | Classical, adaptive | Varies (Beta) | Experimenting with adaptive strength |
| **Patricia Auto** | Adaptive | Varies | Balanced strength with automatic adjustment |
| **Alcamist** | Attack-oriented | — | Practicing against sharp, human-style attacks |
| **Orvath, Zerath, Vaelthor, Eryndor, Drawfish** | Ovum Gen 2 | — | Five local engines with distinct characters |

**Classical engines** search many positions quickly and rely on hand-tuned evaluation. **Neural engines** such as Maia use models trained on human games and tend to choose moves people actually play. **Adaptive engines** adjust their strength during a game.

Engines run locally. The first search after loading can be slow while bundled workers and models start. Later searches are faster. Strength labels such as "(3500)" describe the engine's approximate rating, not a guarantee of the moves it will choose in every position.

---

## Settings Persistence and Configuration Files

Your settings persist between visits in the same browser. Clearing browser data or using a different browser or device starts from defaults, unless you have exported your configuration.

A configuration export covers every control in the app. Use it to:

- Back up your setup before experimenting
- Move your setup to another computer
- Share a setup with someone else (review it first, since it includes your repertoire lines)

If an imported configuration has an unrecognized option, the app keeps the valid settings and reports the problem.

---

## Recommended Setups

| Goal | Engine | Depth | Display | Tempo |
|------|--------|-------|---------|-------|
| **Post-game review** | Komodo (3500) | 14–15 | Lines 5, Eval Badges on | Not applicable |
| **Learning openings** | Maia 3 (2600) | 10 | Lines 3, Hint Preview: Pin | Not applicable |
| **Studying tactics** | Komodo (3500) | 12 | Hint Preview: Mate, Free Piece | Not applicable |
| **Fast-game practice** | Patricia Auto | 8 | Lines 2, Thickness 10 | Use Presets → Bullet |
| **Slow-game study** | Komodo (3500) | 12 | Lines 4 | Use Presets → Blitz |

Start with a preset, then adjust one setting at a time so you can see how each one changes the result.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
|---------|--------------|-----|
| No arrows appear | Engine is set to None, or Hide Arrow is on | Choose an engine and turn off Hide Arrow |
| First search is slow | Engine and models are loading | Wait for the first result; later searches are faster |
| Board does not appear | Files not loaded | Serve the folder with a local server and check the browser console |
| Opening book has no effect | Position is not in the selected book, or Opening Moves is 0 | Choose a matching book or raise Opening Moves |
| Repertoire line rejected | An illegal move in the line | Use Validate to find the line number, then correct the move |
| Config fails to load | Text was edited or incomplete | Re-export from a working setup and paste the full block |
| Settings reset unexpectedly | Browser data was cleared or a preset was loaded | Restore from a saved export |
| Font looks different | Google Fonts blocked or offline | The app falls back to system fonts; this is cosmetic |

---

## Frequently Asked Questions

**Does the app send my games or positions to a server?**
Engine analysis runs locally in your browser. Links you click, such as Discord, YouTube, and music searches, open external sites and are governed by those sites.

**Can I use it on a phone?**
Yes. The layout adapts to narrow screens, though analysis is more comfortable on a larger display.

**Why do two engines show different moves?**
Engines evaluate positions differently. A classical engine emphasizes calculation; a neural engine emphasizes human-like choices. Compare them to understand the position from more than one angle.

**What is the difference between Presets and Config?**
Presets are built-in configurations. Config saves and restores whatever you have set, including changes made after loading a preset.

**Why does the version say v40.1.0 but the stylesheet says v40.2?**
The header and the stylesheet version are maintained separately. Keep them aligned when releasing.

---

## Project Structure

```
index.html          Main page: all tabs and controls
style.css           Stylesheet (loaded as style.css?v=40.2)
config.js           Default configuration values
variable.js         Shared runtime variables
repertoire.js       Repertoire parsing and validation
index.js            Application logic and event handling
chessboard/         Chessboard interface and bundled jQuery
../lib/chess_min.js Chess rules library
../utils/           style-policy.js, tempo.js, retired-features.js
../ovum/            Ovum Gen 2 engines, README, and licenses
```

---

## Versioning and Changelog

This project uses [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH`.

| Part | Increments when |
|------|-----------------|
| **MAJOR** | Breaking changes to the configuration format, or removed features |
| **MINOR** | New features or engines, backward compatible |
| **PATCH** | Bug fixes, tuning, and visual corrections |

### Changelog

#### v40.1.0 (current)
- **Added:** Ultra Bullet mode, Ovum Gen 2 engines, Presets, Themes, Music panel.

#### v40.2 (stylesheet)
- **Changed:** Stylesheet cache version set to `v40.2`. Keep in sync with the header version.

> Add an entry for every release. Use the headings **Added**, **Changed**, **Fixed**, and **Removed**.

---

## Credits and Third-Party Components

- **Original project:** [Red-Eric/ChessHv3](https://github.com/Red-Eric/ChessHv3)
- **Stockfish 19 Lite (WASM):** GPL-3.0
- **ONNX Runtime Web:** MIT
- **Maia 3 (5M):** See bundled notices
- **Ovum Gen 2 Engines:** [Discord community](https://discord.gg/8AD5q2ma6)
- **Chessboard and jQuery:** Bundled under their own licenses

Full third-party notices are in `../ovum/licenses/THIRD-PARTY.md`.

---

## License

The project bundles components under several licenses, including AGPL-3.0, GPL-3.0, and MIT. Read the files in `../ovum/licenses/` before you redistribute the project. Make sure any license you attach to original code is compatible with the bundled components.

---

## Responsible Use

Lunar Chess Assist is designed for study, analysis, and practice. Using engine suggestions or automation in rated or live games is prohibited by the fair-play rules of chess.com, Lichess, and most other platforms, and can lead to account closure. Use the app for review, preparation, and unrated play.
