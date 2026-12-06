# Profile v3: design spec

The README should look like part of GitHub, not a poster stuck onto it. Every plate uses GitHub's own system: Primer colours, Mona Sans, Octicons, 6 px radius, 1 px borders. Pictures carry the meaning and words are labels only.

## System (all in `scripts/v3/primer.mjs`)

- **Colour.** Only the tokens in `LIGHT` and `DARK`, never a new hex. Ground is transparent, so the plate sits on the README's own background. Cards use `bg` fill + `border` stroke. Accent blue = links and names. Purple `done` = merged work. Greens `contrib[0..4]` = activity. Everything else is `fg` or `fgMuted`.
- **Type.** Mona Sans only, via `fontCss()`. Sizes from `SIZE`: 12 meta, 14 body, 16 title, 20/24 display. Weights: 400 body, 500 labels and numbers, 600 names and titles. Sentence case. No tracked capitals, no monospace.
- **Icons.** Octicons via `icon()`, 16 px beside 12 to 14 px text, 24 px for feature icons. Brand logos (models, tools) come from Simple Icons (CC0), drawn single colour in `fgMuted` or `fg`, never in brand colours.
- **Shape.** Cards: `rx=6`, 1 px stroke, 16 px padding. Gaps: 8, 16, 24. Hairlines: `border`.
- **Motion.** At most one slow loop per plate (SMIL, 3 s or slower, low amplitude), and the still frame must read on its own. No bounces, no glows, no gradients except the contribution greens.
- **Text safety.** Measure every string with `measure()`; use `fit()` or wrap so nothing touches a card edge. Minimum 16 px clear padding inside cards.
- **Both themes.** Each plate is written as `assets/v3/<name>-light.svg` and `assets/v3/<name>-dark.svg` from one draw function.
- **Words.** Copy comes from `data/v3-copy.json`. Do not invent or add text. Numbers come from data files, never typed in.
- **Alt text.** `<title>` names the plate; `<desc>` says what it shows in one plain sentence, including the numbers.

## Plates

| File | Size | What it is |
| :-- | :-- | :-- |
| `now` | 860 × 240 | What he builds at GUS. Left, a 6 × 5 grid of `mortar-board` icons (30 universities) in `fgMuted`. Thin connector lines run right into one card in the middle: `shield-check` icon + the gateway label. From the card, lines fan out to a column of model marks on the right (OpenAI, Anthropic, Gemini, Groq, Ollama as Simple Icons). One loop: a small accent dot travels along each line, staggered. Labels under the left grid and right column from copy. |
| `repo-<name>` | 424 × 112 | A pinned-repo card exactly like github.com: `repo` icon + name in accent 600 14 px, description 12 px `fgMuted` (max 2 lines, wrapped by measure), bottom row language dot (12 px circle, `LANG` colour) + language, `star` icon + count, `repo-forked` icon + count when above 0. |
| `upstream` | 860 × auto | Header: `git-merge` icon in `done` + "<n> merged pull requests" 16/600 + muted "in <m> projects". Then a 4-column grid of tiles (gap 16): org avatar 32 px circle (embedded JPEG), `owner/` muted + repo 14/600, and `git-merge` + count in `done`. Sorted by count, then name. |
| `work` | 860 × 160 | One horizontal track, Nov 2021 to now, years as 12 px muted ticks. Each role is a segment of the track (rounded, `border` fill; the current one `accent` with a slow pulse dot at its end). Company 14/600 and role 12 muted, alternating above and below the track so short segments never collide. |
| `link-<name>` | auto × 32 | A Primer default button: `bgMuted` fill, `border` stroke, rx 6, icon 16 + label 14/500 `fg`, 12 px side padding. Names: site (globe), writing (book), x (Simple Icons x), linkedin (drawn "in" mark), email (mail). |
| `journey`, `skyline`, `live` | as today | The existing activity plates redrawn in Primer: greens `contrib` for activity, Mona Sans, Primer cards for the live tiles. Same data, same structure, same alt text facts. |
| `post-<slug>` | 280 × 236 | A writing card: cover image top (280 × 150, rx 6 top corners, embedded JPEG under 40 KB), title 14/600 up to 2 lines, date 12 muted. |
| `toolkit` | 860 × 56 | One evenly spaced row of 16 single-colour tool and model marks (24 px, `fgMuted`), no labels. The alt text lists them. |
