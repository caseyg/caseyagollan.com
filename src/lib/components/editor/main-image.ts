import { getContext, setContext } from 'svelte';

/** The post's main image as the rich editor's figures see it: which picture it is, and how to change it. */
export interface MainImage {
	/** The address of the main image, or empty for none. */
	readonly src: string;
	/** Makes the picture at `src` the main image, or with nothing, leaves the post without one. */
	set(src?: string): void;
}

const KEY = Symbol('main-image');
export const setMainImage = (main: MainImage) => setContext(KEY, main);
/** Undefined where the post being written has no main image to choose. */
export const getMainImage = () => getContext<MainImage | undefined>(KEY);
