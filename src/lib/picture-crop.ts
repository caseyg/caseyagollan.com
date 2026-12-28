/** Cropping a picture of a post: a new file is cut from it, and the one it was cut from is remembered while the page is open. */
import { cropImage, type ImageCrop } from '@ui-sdk/core/image';
import type { ImageSize } from './image-size';

export type { ImageCrop };

/** Canvases on phones hold no more than about this many pixels. */
const MOST_PIXELS = 16_000_000;

/** Whether a picture can be cropped: a GIF would lose its movement, and a drawing in SVG its sharpness. */
export const canCrop = (src: string) => !!src && !/\.(gif|svg|mp4|m4v|mov|webm)$/i.test(src.split(/[?#]/)[0]) && !/^data:image\/(gif|svg)/i.test(src);

/** Whether a crop is the picture as it is. */
export const isWhole = (crop: ImageCrop, size: ImageSize) => !crop.rotation && !crop.flipX && !crop.flipY && crop.x <= 0 && crop.y <= 0 && crop.width >= size.width && crop.height >= size.height;

/** The size a crop is saved at: its own pixels, or as many as a canvas holds. */
export function croppedSize({ width, height }: ImageSize): ImageSize {
	const scale = Math.min(1, Math.sqrt(MOST_PIXELS / (width * height)));
	return { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)) };
}

/** Whether any of the picture can be seen through. */
async function seeThrough(file: Blob): Promise<boolean> {
	const image = await createImageBitmap(file);
	const canvas = document.createElement('canvas');
	const context = canvas.getContext('2d', { willReadFrequently: true });
	if (!context) return true;
	canvas.width = Math.min(256, image.width);
	canvas.height = Math.min(256, image.height);
	context.drawImage(image, 0, 0, canvas.width, canvas.height);
	image.close();
	const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
	for (let at = 3; at < data.length; at += 4) if (data[at] < 250) return true;
	return false;
}

export interface CroppedPicture extends ImageSize { file: File }

/** Cuts a crop out of a picture, as a file of the same kind where the browser can write it. */
export async function cropPicture(picture: Blob, crop: ImageCrop): Promise<CroppedPicture> {
	const size = croppedSize(crop);
	const cut = (type: string) => cropImage(picture, crop, { ...size, type, ...(type === 'image/png' ? {} : { quality: 0.92 }) });
	const type = picture.type === 'image/png' || picture.type === 'image/jpeg' ? picture.type : 'image/webp';
	let file = await cut(type);
	// Safari writes no WebP and answers with a PNG, many times the size: a JPEG says the same unless it is see-through.
	if (type === 'image/webp' && file.type !== type && !(await seeThrough(file))) file = await cut('image/jpeg');
	return { file, ...size };
}

const cuts = new Map<string, { src: string; crop: ImageCrop }>();
/** The picture this one was cut from here, and where, so its crop can be changed or undone. */
export const cutFrom = (src: string) => cuts.get(src);
export const rememberCut = (src: string, from: { src: string; crop: ImageCrop }) => void cuts.set(src, from);
