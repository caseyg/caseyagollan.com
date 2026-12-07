/**
 * Where a post's photos go in its social copies: each photo sits on one post of each network's
 * thread, or on none. Shared by the syndicate page, its components and the server that checks them.
 */
import { PHOTO_LIMITS, type SocialService } from './social-text';

/** The post a photo is on in each network's thread, counted from 0. A network left out doesn't get the photo. */
export type Placement = Partial<Record<SocialService, number>>;
export interface ThreadPhoto { url: string; alt: string; on: Placement }
/** A photo as the post stores it: `post` for every network, or `on` once networks differ. */
export interface StoredPhoto { url: string; alt: string; post?: number; on?: Placement }

/** What a dragged photo carries: its address. */
export const PHOTO_DRAG_TYPE = 'application/x-thread-photo';

const SERVICES: SocialService[] = ['bluesky', 'mastodon'];
const room = (service: SocialService) => PHOTO_LIMITS[service].count;

/**
 * Photos as the page starts with them: where the post stored them, else on the first post.
 * A post holds only so many, so the ones past that start on no post.
 */
export function startPhotos(photos: StoredPhoto[]): ThreadPhoto[] {
	const used = new Map<string, number>();
	return photos.map(photo => {
		const on: Placement = {};
		for (const service of SERVICES) {
			const post = photo.on ? photo.on[service] : photo.post ?? 0;
			if (post === undefined) continue;
			const key = `${service}:${post}`, count = used.get(key) ?? 0;
			if (count >= room(service)) continue;
			used.set(key, count + 1);
			on[service] = post;
		}
		return { url: photo.url, alt: photo.alt, on };
	});
}

/** The post a photo is on in a thread of `count` posts: one past the end counts as the last. */
export function postOf(photo: ThreadPhoto, service: SocialService, count: number): number | undefined {
	const post = photo.on[service];
	return post === undefined ? undefined : Math.min(post, Math.max(0, count - 1));
}

/** The photos on one post of a network's thread, in the post's order. */
export const photosOn = (photos: ThreadPhoto[], service: SocialService, index: number, count: number) => photos.filter(photo => postOf(photo, service, count) === index);

/** Whether a photo can go on a post: it is there already, or the post has room on every network named. */
export function canPlace(photos: ThreadPhoto[], url: string, services: SocialService[], index: number, counts: Placement): boolean {
	return services.every(service => {
		const there = photosOn(photos, service, index, counts[service] ?? 1);
		return there.some(photo => photo.url === url) || there.length < room(service);
	});
}

/** Put a photo on a post of the networks named, taking it off the post it was on there. */
export function placePhoto(photos: ThreadPhoto[], url: string, services: SocialService[], index: number, counts: Placement): ThreadPhoto[] {
	if (!canPlace(photos, url, services, index, counts)) return photos;
	return photos.map(photo => photo.url === url ? { ...photo, on: { ...photo.on, ...Object.fromEntries(services.map(service => [service, index])) } } : photo);
}

/** Take a photo off the networks named. */
export function removePhoto(photos: ThreadPhoto[], url: string, services: SocialService[]): ThreadPhoto[] {
	return photos.map(photo => photo.url === url ? { ...photo, on: Object.fromEntries(Object.entries(photo.on).filter(([service]) => !services.includes(service as SocialService))) } : photo);
}

/**
 * A post taken out of the networks' thread: the photos on later posts move up with their posts,
 * and the ones that were on it go on no post there.
 */
export function dropPost(photos: ThreadPhoto[], services: SocialService[], index: number): ThreadPhoto[] {
	return photos.map(photo => {
		const on: Placement = {};
		for (const [service, post] of Object.entries(photo.on) as [SocialService, number][]) {
			if (!services.includes(service) || post < index) on[service] = post;
			else if (post > index) on[service] = post - 1;
		}
		return { ...photo, on };
	});
}

/** One network's placement copied to the others, as when one text becomes shared. */
export function sharePlacement(photos: ThreadPhoto[], from: SocialService, to: SocialService[]): ThreadPhoto[] {
	return photos.map(photo => {
		const on = { ...photo.on };
		for (const service of to) { if (photo.on[from] === undefined) delete on[service]; else on[service] = photo.on[from]; }
		return { ...photo, on };
	});
}

/**
 * The photos a send carries, for the networks it goes to: each with the post it is on there.
 * `post` repeats the first network's, for readers that know one placement only.
 */
export function chosenPhotos(photos: ThreadPhoto[], services: SocialService[], counts: Placement): Required<StoredPhoto>[] {
	return photos.flatMap(photo => {
		const on: Placement = {};
		for (const service of services) { const post = postOf(photo, service, counts[service] ?? 1); if (post !== undefined) on[service] = post; }
		const first = services.map(service => on[service]).find(post => post !== undefined);
		return first === undefined ? [] : [{ url: photo.url, alt: photo.alt, post: first, on }];
	});
}

/** A stored photo as one network sends it; nothing when that network doesn't get it. */
export function photoFor<T extends StoredPhoto>(photo: T, service: SocialService): (Omit<T, 'on' | 'post'> & { post?: number }) | undefined {
	const { on, post: shared, ...rest } = photo;
	const post = on ? on[service] : shared ?? 0;
	return post === undefined ? undefined : { ...rest, ...(post ? { post } : {}) };
}
/** The photos one network sends, each on its post there. */
export const photosFor = <T extends StoredPhoto>(photos: T[], service: SocialService) => photos.flatMap(photo => photoFor(photo, service) ?? []);
