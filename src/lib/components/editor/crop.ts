import { getContext, setContext } from 'svelte';
import type { ImageSize } from '$lib/image-size';

/** Opens the crop dialog on a picture; `put` is given the cropped one's address and size once it is on the site. */
export type Crop = (src: string, put: (src: string, size: ImageSize) => void) => void;

const KEY = Symbol('crop');
export const setCrop = (crop: Crop) => setContext(KEY, crop);
/** Undefined where pictures can't be uploaded, and so can't be cropped. */
export const getCrop = () => getContext<Crop | undefined>(KEY);
