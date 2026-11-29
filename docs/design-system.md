# Foothold design system: Tape & Tile

The rules every page follows. Agreed with the user one question at a time on 2026-11-29, each from a mockup, after an
inventory found 7 link styles, 4 tag looks, 3 list containers and 11 font sizes. A new page or component takes what is
here; a change to the look is made here first. Tokens live in `apps/web/src/app/globals.css`; shared pieces in
`apps/web/src/components/ui/`.

## Palette

Paper (`page`, `surface`), navy ink (`ink`, `muted`), hairlines (`hairline`), cobalt for links (`link`), mustard for
the one primary key (`primary`), green for a status (`tile-green`), dark red for problems (`danger`), dark mustard for
"close, worth asking" (`caution`). Family colours: cobalt, mustard and green tiles (`lib/matches/tiles.ts`).

## 1. Actions: keys and links

| Kind | Looks like | Used for |
|---|---|---|
| Primary key | Mustard keycap, ink edge and shadow | The one next step on a screen ("Write my first message"). At most one a screen |
| Secondary key | Paper keycap, ink edge and shadow | Every other thing you press: Save, Read the full posting, LinkedIn ↗ |
| Text link, on its own | Cobalt, no underline; underline on hover | See all, Back, Website, Remove. Never "→" |
| Text link, inside a sentence | Cobalt with an underline | A link in running text (cobalt on ink is about 2.3:1, so colour alone is not enough there) |
| Leaving Foothold | "↗" after the words, opens a new tab | LinkedIn, the original posting, a company's site. The only arrow in the interface |

Blue is kept on purpose (user: it tells a link from the text around it); the underline is what read badly.

## 2. Things you open: whole cards and rows

- A card or a row that leads somewhere is pressable as a whole. There is no "Open" key.
- Its name is ink at rest and turns cobalt under the pointer, and a card lifts a little; no arrow (user: arrows read
  badly). The frame and shadow are what say "you can open this", so they stay on every pressable card.
- Keys inside it (Save, Not for me, Remove) stay keys and sit above the whole-card link.
- **Shadows belong to keys** (user, 2026-11-29): at rest a card has its ink frame only and no shadow; under the pointer
  it lifts with a hard shadow. Keys keep their keycap lip, so on a still page only keys look raised and a key never
  passes for a card. The role page's action card is a framed sheet with no shadow too. Things that float over the page
  (menus, dialogs, the Undo bar) keep their soft elevation shadow.

## 3. Tags: a frame means "you can press it"

| Tag | Looks like |
|---|---|
| A fact (level, stage, batch, skill, location) | Grey (`wash`) block, mono, no frame |
| A family (Product, Data...) | Its tile colour, mono, no frame |
| A status (Saved, Reached out) | Green tile, mono, no frame |
| A filter you press | A key; mustard when on |

Nothing that cannot be pressed has a frame, and mustard stays the primary key's colour alone.

## 4. Cards or rows

- **Cards** (paper, ink frame; a hard shadow only under the pointer) for the few items you decide on one by one:
  Today's five, Saved.
- **Rows** (hairline between them) for long lists you browse: Companies, Jobs, More roles.
- Corners are square everywhere; no rounded panels.

## 5. Type: six sizes

| Token | Size | Used for | Face |
|---|---|---|---|
| `text-title` | 30px | The page's title (h1), a role's title | Schibsted, black weight |
| `text-section` | 20px | A section heading | Barlow Condensed, capitals |
| `text-item` | 17px | A card's or row's name | Schibsted, bold |
| `text-body` | 15px | Running text, asks, one-liners | Schibsted |
| `text-secondary` | 13px | Secondary lines: role under a company, keys | Schibsted, muted when secondary |
| `text-note` | 11px | Tags, dates, sources, "found by web search" | Martian Mono |

No other size, no raw pixel sizes (`text-[15px]` and the like), no Tailwind defaults (`text-sm`, `text-xl`...). The one
exception is the Foothold logo in the top bar, which is a mark, not text. Pages from the earlier assignments that are
not in Foothold's navigation (goals, progress, reminders, the old job search) are not migrated.

## Checking

A page follows this before it is shown: at 390px and 1440px, keyboard only (every pressable thing reachable, focus
visible), console clear, and each new colour pair at WCAG AA (4.5:1 text, 3:1 controls).
