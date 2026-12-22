/*
 * When the page changes shape. The stylesheets repeat the first of these, because media
 * queries cannot read variables.
 */

/** Words go under the objects instead of beside them. */
export const PORTRAIT = "(max-width: 980px), (max-aspect-ratio: 17/20)"
/** Too little height for held screens, so the page stays plain. Narrow windows need more, since words wrap. */
export const CRAMPED = "(max-height: 429px), (max-width: 1199px) and (max-height: 509px)"
/** About certainly scrolls below this height. The room measures it properly once it is running. */
export const SHORT = 560
