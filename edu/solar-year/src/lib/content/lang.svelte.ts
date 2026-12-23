import type { Lang } from '#lib/content/i18n.ts';

/** The UI language every view reads. The layout sets it from `<html lang>` (boot.js) before any content renders. */
/** `chosen` is set only by the switch: a shared link carries a language only then. */
export const ui = $state<{ lang: Lang; chosen?: Lang }>({ lang: 'cs' });
