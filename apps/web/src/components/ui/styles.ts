// The shared class strings of the design system (docs/design-system.md, agreed with the user 2026-11-29). A page takes
// its links, tags and pressable cards from here, never a local copy, so the same thing looks the same everywhere.

export const FOCUS = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** A text link on its own (See all, Back, Website, Remove): cobalt, underline only under the pointer, no "→". */
export const LINK = `text-link underline-offset-4 hover:underline ${FOCUS}`;
/** A link inside running text keeps its underline: cobalt on ink is about 2.3:1, too close for colour alone. */
export const LINK_INLINE = `text-link underline underline-offset-4 hover:text-ink ${FOCUS}`;
/** The small size a link on its own takes under a section (See all, Show more, Change). */
export const LINK_SMALL = `self-start text-secondary ${LINK}`;

const TAG = "inline-flex items-center px-1.5 py-0.5 font-mono text-note leading-4";
/** A fact (level, stage, batch, skill): grey, no frame; a frame means "you can press it". */
export const TAG_FACT = `${TAG} bg-wash text-ink`;
/** A status (Saved, Reached out): green, the word says which. */
export const TAG_STATUS = `${TAG} bg-tile-green text-tile-off`;

/** A key that stays pressed while it is on (the Tracker's stage filter): a thin frame at
 *  rest, ink when pressed. Put aria-pressed on it. */
export const KEY_TOGGLE = "min-h-9 border border-ink px-2 text-secondary text-ink hover:bg-wash aria-pressed:bg-ink aria-pressed:text-surface focus-visible:outline-3 focus-visible:outline-focus";

/** A card or row that opens as a whole: put on the container, with PRESSABLE_LINK on its name's link. The name turns
 *  cobalt under the pointer; keys inside sit above the link with PRESSABLE_KEYS. */
export const PRESSABLE = "group relative has-[a[data-whole]:focus-visible]:outline-3 has-[a[data-whole]:focus-visible]:outline-offset-2 has-[a[data-whole]:focus-visible]:outline-focus";
/** A card is quiet at rest, a frame only, and lifts with a hard shadow under the pointer (user, 2026-11-29, option B):
 *  at rest only keys carry a shadow, so a key never passes for a card. */
export const PRESSABLE_CARD = `${PRESSABLE} transition-[translate,box-shadow] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_var(--color-ink)]`;
/** The name's link, stretched over the whole card or row. Pass data-whole too. */
export const PRESSABLE_LINK = "text-ink group-hover:text-link focus-visible:outline-none after:absolute after:inset-0 after:content-['']";
/** Keys and links inside a pressable card or row, above the stretched link. */
export const PRESSABLE_KEYS = "relative z-10";
