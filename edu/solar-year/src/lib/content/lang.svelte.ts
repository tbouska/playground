import type { Lang } from '#lib/content/i18n.ts';

/** The UI language every view reads. The layout sets it from `<html lang>` (boot.js) before any content renders. */
export const ui = $state<{ lang: Lang }>({ lang: 'cs' });
