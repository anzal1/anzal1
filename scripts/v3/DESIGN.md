# Profile v3: design spec

The README should look like part of GitHub, not a poster stuck onto it. Every plate uses GitHub's own Primer colours and Mona Sans, Octicons, 6 px radius, 1 px borders. Pictures carry the meaning and words are labels only.

## System (all in `scripts/v3/primer.mjs`)

- **Colour.** GitHub's own Primer tokens, nothing else. Dark (the priority look): bg `#0d1117`, bgMuted `#151b23`, fg `#f0f6fc`, fgMuted `#9198a1`, border `#3d444d`, accent `#4493f8`, done (merged) `#ab7df8`, success `#3fb950`, contribution greens `#151b23 #033a16 #196c2e #2ea043 #56d364`. Light: bg `#ffffff`, bgMuted `#f6f8fa`, fg `#1f2328`, fgMuted `#59636e`, border `#d1d9e0`, accent `#0969da`, done `#8250df`, success `#1a7f37`, greens `#eff2f5 #aceebb #4ac26b #2da44e #116329`. Aliases: `bg`/`raise`, `bgMuted`/`raise2`, `fgMuted`/`fg2`, `border`/`line`, `fg3` (dimmest text), `done`, `success`/`data`, `contrib[0..4]`. Ground is transparent so plates sit on the README background; checked on `#0d1117` and `#ffffff`.
- **Type.** One face: Mona Sans (GitHub's own), 400/500/600, embedded from `data/fonts-mona.json` (built by `fonts_mona.py`). No italics, no serif, no monospace, no tracked caps, sentence case. Face keys are weights: `fa(600)`, `measure(text, size, 600)`, `fit(...)`. Old role names (`display600`, `text400`, `mono500` ...) still resolve to Mona weights. Scale (`SIZE`) for plates shown at about 860 px: meta and labels 13/500, body 15/400, emphasis 16, titles 18 to 20/600, display numbers 28 to 32/600. Tabular figures on.
- **Icons.** Octicons via `icon()`, 16 px beside text, 24 px for feature icons. Brand logos from Simple Icons (CC0), single colour in `fgMuted`.
- **Shape.** Cards: `rx=6` (`RADIUS`), 1 px `border` stroke, 16 px padding. Gaps 8, 16, 24.
- **Motion.** At most one slow loop per plate (SMIL, 3 s or slower, low amplitude); the still frame reads on its own.
- **Text safety.** Measure every string with `measure()`; wrap or `fit()` so nothing touches an edge.
- **Both themes.** Each plate is written as `assets/v3/<name>-light.svg` and `-dark.svg` from one draw function.
- **Words.** Copy from `data/v3-copy.json`; numbers from data files. No em dashes. `<title>` names the plate, `<desc>` says what it shows with the numbers.

## Plates

| File | Size | What it is |
| :-- | :-- | :-- |
| `repo-<name>` | 424 × 128 | A pinned-repo card exactly like github.com: `repo` icon + name in accent 600 14 px, description 12 px `fgMuted` (max 2 lines, wrapped by measure), bottom row language dot (12 px circle, `LANG` colour) + language, `star` icon + count, `repo-forked` icon + count when above 0. |
| `upstream` | 860 × auto | Header: `git-merge` icon in `done` + "<n> merged pull requests" 16/600 + muted "in <m> projects". Then a 4-column grid of tiles (gap 16): org avatar 32 px circle (embedded JPEG), `owner/` muted + repo 18/600, and `git-merge` + count in `done`. Sorted by count, then name. |
| `career` | 860 × auto | Career, from `career` in the copy file, newest first. Accent-blue rail on the left with one node per role: the current role is filled with one slow pulse (4 s), others hollow. Per role: company 20/600 `fg`, role 15/500 `fgMuted`, period right-aligned 13/500 `fg3` ("Aug 2026 to now"), then points 15/400 `fgMuted` each with a small accent tick, wrapped by `measure()`. 24 between roles with a hairline, 8 between points. No cards. |
| `link-<name>` | auto × 32 | A button: `bgMuted` fill, `border` stroke, rx 6, icon 16 + label 13/500 `fg`, 12 px side padding. Names: site (globe), writing (book), x (Simple Icons x), linkedin (drawn "in" mark), email (mail). |
| `journey`, `skyline`, `live` | as today | The existing activity plates in Primer: GitHub green `contrib` ramp for activity, 28 to 32 display numbers, 13 labels, cards for the live tiles. Same data, same structure, same alt text facts. |
| `post-<slug>` | 280 × 256 | A writing card: cover image top (280 × 150, rx 6 top corners, embedded JPEG under 40 KB), title 16/600 up to 3 lines, date 13 muted. |
| `toolkit` | 860 × 56 | One evenly spaced row of 16 single-colour tool and model marks (24 px, `fgMuted`), no labels. The alt text lists them. |
