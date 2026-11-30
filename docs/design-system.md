# Design system

Vellum uses the **monopo saigon** style from Refero Styles as its design system:
<https://styles.refero.design/style/3e52dd36-6ab1-48c6-bc40-47ef6d33abc2>.
That page is the source of truth. This file records the tokens and rules the app depends on, so the
build does not rely on the page staying online. The tokens live in code in `src/tokens.css`.

## Character

Radical monochrome editorial: black, white and greys, large light-weight type, sharp corners,
full-pill buttons, and one iridescent gradient used only as hero media. The numbers carry the page.

## Colour

| Token | Value | Use in Vellum |
| --- | --- | --- |
| `--color-obsidian` | `#000000` | Text, 1 px rules, borders on light surfaces, dark bands |
| `--color-paper` | `#ffffff` | Canvas; text on dark bands |
| `--color-inkstone` | `#181818` | Method notes and long-form copy |
| `--color-felt-gray` | `#6d6d6d` | Labels, units, coverage notes (5.2:1 on white) |
| `--color-slate-pill` | `#636363` | The one filled button (white text, 6.0:1) |
| `--color-ash-mist` | `#9a9a9a` | Disabled states only (2.8:1, never for text people must read) |
| `--color-pewter` | `#808080` | Hover layers |
| `--gradient-iridescent-fade` | `linear-gradient(90deg, rgb(160 224 171), rgb(255 172 46) 50%, rgb(165 45 37))` | Landing hero backdrop and the share-card band only |

No other colour appears in the interface: no red or green for losses or gains. Sign and words carry
meaning.

The official "Powered by Hyperliquid" badge sits on the black footer band in Hyper Foundation's own
White colourway, exactly as supplied. Their trademark guidelines forbid recolouring or altering it, or
combining it with the Vellum mark, so swap colourways from their brand kit rather than editing it.

Token icons in the "By market" list are a second, deliberate exception. Each is that project's own
logo, loaded from Hyperliquid's app at 20 px beside the ticker and never recoloured. They help people
recognise markets at a glance, the ticker always carries the meaning, and a missing icon is simply
left out.

The page canvas and the footer are obsidian, so pulling to refresh or bouncing on mobile shows black at
both ends instead of a white gap.

## Type

The style's face is Roobert (commercial). Vellum ships its named substitute, Inter, under the SIL
Open Font License. Every number uses tabular figures.

| Role | Size | Weight | Line height |
| --- | --- | --- | --- |
| Display / landing headline | 78 px (48 px mobile) | 300 | 1.1 |
| Receipt headline figure | 94 px (56 px mobile) | 400 | 0.76 |
| Section heading | 39 px | 300 | 1.19 |
| Body, receipt lines | 18 px | 400 | 1.21 |
| Small body | 16 px | 400 | 1.15 |
| Caption | 12 px | 400 | 1.19 |

Never above weight 400 at 45 px or larger.

## Shape, space and motion

- Radius: 0 px for cards, inputs, images and rows; 75 px for buttons and tags. Nothing in between.
- No shadows. Surfaces separate by colour inversion and 1 px rules.
- Spacing on a 4 px base: 8, 12, 28, 40, 48, 64, 68, 152. Page max width 1078 px, section gap 46 px,
  element gap 14 px, card padding 34 px.
- Motion: `cubic-bezier(0.19, 1, 0.22, 1)` at 0.8 s for glides, `ease` 0.4 s for colour and opacity.
  Under `prefers-reduced-motion` everything becomes an instant change.
- Landing hero: the liquid field is three blurred colour pools (oxblood, amber, sage) on their own
  23, 29 and 37 s loops, transforms only. On load the headline rises word by word (0.12 s apart),
  then the address form (0.9 s) and the notes (1.15 s) glide in.

## Components

- **Ghost pill button.** Transparent, 1 px border (black on light, `rgb(255 255 255 / 0.3)` on dark),
  75 px radius, 11 px × 33 px padding, 16 px text.
- **Filled neutral pill.** Slate fill, white text and border. The only filled action.
- **Text link.** No underline, no radius; context and spacing mark it.
- **List row.** No chrome: label left, value right, 1 px rule between rows.
- **Iridescent hero.** The gradient on an obsidian base, with headline text over the dark part at
  4.5:1 or better.
