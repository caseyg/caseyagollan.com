import { isPassageKind } from '$lib/passages';

/** The lenses that gather words, so `/posts/<anything else>` stays free for other pages. */
export const match = isPassageKind;
