import { getContext, setContext } from 'svelte';

/** Opens the trimmer on a video of the post. Undefined for one that can't be trimmed now. */
export type TrimVideo = (src: string) => (() => void) | undefined;

const KEY = Symbol('trim');
export const setTrim = (trim: TrimVideo) => setContext(KEY, trim);
/** Undefined where a post's videos can't be trimmed. */
export const getTrim = () => getContext<TrimVideo | undefined>(KEY);
