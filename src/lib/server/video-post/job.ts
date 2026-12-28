/**
 * Turns an uploaded video into a post, a step at a time: first what is said in it, a minute of
 * sound at a time, as paragraphs; then for each paragraph the picture on screen, with a caption
 * and a link to its moment. Each piece goes into the draft as soon as it is ready. What a step
 * needs from outside comes through `VideoTools`; `store.ts` runs the steps and keeps the state.
 */
import { parseImageSize, type ImageSize } from '../../image-size';
import { serializeFigure, type FigureAlign } from '../../markdown-figure';
import { clock, momentAddress, opening, type AwaitedCaption, type AwaitedPictures, type VideoPostStatus } from '../../video-post';
import { besideAlign, DIVIDER, type PostLayout } from '../../video-layout';
import { addBlock, addBlockBefore, changesSince, dividerAfter, findLine, isGone, openDraft, removeBlock, videoPlace, type Doc, type Place } from './draft';
import { paragraphs, plainMarkdown, settleWindow, WINDOW, withoutRepeat, type Segment } from './transcript';

export interface Picture { data: Uint8Array<ArrayBuffer>; type: string }
export interface Description { /** Shows the same thing as the picture before it. */ same: boolean; alt: string; caption: string }

export interface VideoTools {
	/** How long the video is, in seconds, whether it has sound, and its size where the file says. Throws `VideoProblem` when it can't be used. */
	facts(): Promise<{ duration: number; sound: boolean; size?: ImageSize }>;
	/** What is said in a piece of the video, timed from the piece's start. */
	hear(start: number, length: number): Promise<Segment[]>;
	/** The picture on screen at a moment. */
	frame(at: number): Promise<Picture>;
	/** Stores a picture for the post, and answers its address. */
	keep(picture: Picture): Promise<string>;
	/** A picture stored before. */
	kept(address: string): Promise<Picture>;
	/** Tells `writing` the caption so far, as the model writes it. */
	describe(picture: Picture, said: string, previous?: { picture: Picture; caption: string }, writing?: (caption: string) => void): Promise<Description>;
	/** The model that writes the captions, as an authorship mark names it. */
	author: string;
	/** The draft's document, or null once it is deleted. */
	read(): Promise<Uint8Array | null>;
	merge(changes: Uint8Array): Promise<unknown>;
	now(): number;
}

/** Something about the video itself that trying again won't change. */
export class VideoProblem extends Error {}

interface Moment {
	/** The second its picture is taken at. */
	at: number;
	/** What is said there; empty for a video with no words. */
	said: string;
	/** Where its paragraph is in the draft. */
	words?: Place;
	/** Where its picture is. */
	figure?: Place;
	/** Where the divider after it is, when pictures go beside the words. */
	divider?: Place;
	picture: 'waiting' | 'added' | 'left out' | 'failed';
	tries: number;
}

export interface VideoPostState {
	video: string;
	/** How the pictures are set; under their paragraphs unless said. */
	layout?: PostLayout;
	state: 'running' | 'done' | 'stopped' | 'failed';
	message?: string;
	duration?: number;
	sound?: boolean;
	size?: ImageSize;
	/** Where the video is in the draft's text, or the end of what was written before. */
	head?: Place;
	/** Up to which second the video has been listened to. */
	heard: number;
	/** What was heard but isn't a whole paragraph yet. */
	rest: Segment[];
	moments: Moment[];
	/** The last picture put in the post, which the next one is compared with. */
	last?: { address: string; caption: string };
	/** Times the step under way has failed. */
	tries: number;
	/** Set while a block is being written, so a write cut short isn't made twice. */
	writing?: boolean;
}

export const newState = (video: string, layout: PostLayout = 'stacked'): VideoPostState => ({ video, layout, state: 'running', heard: 0, rest: [], moments: [], tries: 0 });

/** Takes up a job that stopped, where it was. */
export function resume(state: VideoPostState): void {
	state.state = 'running';
	state.message = undefined;
	state.tries = 0;
	for (const moment of state.moments) if (moment.picture === 'failed') { moment.picture = 'waiting'; moment.tries = 0; }
}

const TRIES = 3;
/** Pictures taken from the video at once. */
const AT_ONCE = 3;
/** Seconds between pictures of a video in which nothing is said, and as many of them as there are at most. */
const SILENT_EVERY = 15;
const SILENT_MOST = 12;

const listening = (state: VideoPostState) => state.duration === undefined || (!!state.sound && state.heard < state.duration);

/** What the editor needs to hold each picture's room before it comes. */
function awaited(state: VideoPostState): { pictures?: AwaitedPictures } {
	if (!state.size) return {};
	const list = state.moments.map(({ at, said, picture }) => ({ at, after: opening(said), state: picture === 'waiting' || picture === 'added' ? picture : 'none' as const }));
	return { pictures: { shape: state.size, list, ...(state.layout === 'beside' ? { beside: true } : {}) } };
}

export function statusOf(state: VideoPostState): VideoPostStatus {
	const { video } = state;
	if (state.state === 'failed') return { video, state: 'failed', message: state.message ?? 'The video could not be read.' };
	if (state.state !== 'running') return { video, state: state.state };
	if (state.duration === undefined) return { video, state: 'starting' };
	if (listening(state)) {
		const heard = plainMarkdown(state.rest.map((one) => one.text).join(' '));
		return { video, state: 'words', done: state.heard, of: state.duration, ...(heard ? { heard } : {}), ...awaited(state) };
	}
	return { video, state: 'pictures', done: state.moments.filter((one) => one.picture !== 'waiting').length, of: state.moments.length, ...awaited(state) };
}

/** The Markdown of a moment's picture: a figure whose caption is marked as the model's and ends with a link to the moment. */
export function figureMarkdown(video: string, at: number, address: string, description: Pick<Description, 'alt' | 'caption'>, author: string, size?: ImageSize, align: FigureAlign = 'full'): string {
	const text = description.caption.replace(/\s+/g, ' ').trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
	const link = `<a href="${momentAddress(video, at)}">${clock(at)}</a>`;
	const alt = description.alt.replace(/\s+/g, ' ').trim();
	return serializeFigure({ src: address, alt, align, caption: `${text ? `<ai by="${author}">${text}</ai> ` : ''}${link}`, ...size });
}

/** What is to be done next: go straight on, wait a little after something failed, or nothing. */
export type Next = 'on' | 'wait' | 'over';

const running = (state: VideoPostState) => state.state === 'running';
const reasonOf = (cause: unknown) => (cause instanceof Error ? cause.message.slice(0, 200) : 'unknown');

/**
 * Does the next piece of work. `save` is called before each write to the draft and at the end, so
 * a step cut short is done again from where it was. Failures are tried again a few times.
 * `captioning` is told each caption as the model writes it.
 */
export async function step(state: VideoPostState, tools: VideoTools, save: () => Promise<void>, captioning?: (caption: AwaitedCaption) => void): Promise<Next> {
	if (!running(state)) return 'over';
	let next: Next = 'on';
	try {
		if (state.duration === undefined) await begin(state, tools);
		else if (listening(state)) await listen(state, tools, save);
		else if (state.moments.some((one) => one.picture === 'waiting')) next = await illustrate(state, tools, save, captioning);
		else finish(state);
		state.tries = 0;
	} catch (cause) {
		next = 'wait';
		if (cause instanceof VideoProblem) fail(state, cause.message);
		else if (++state.tries >= TRIES) fail(state, state.duration === undefined ? 'The video could not be read.' : `The transcript stopped at ${clock(state.heard)}.`);
		console.error(JSON.stringify({ event: 'video_post_trouble', tries: state.tries, reason: reasonOf(cause) }));
	}
	await save();
	return running(state) ? next : 'over';
}

function fail(state: VideoPostState, message: string) {
	if (!running(state)) return;
	state.state = 'failed';
	state.message = message;
}

function finish(state: VideoPostState) {
	const failed = state.moments.filter((one) => one.picture === 'failed').length;
	if (failed) fail(state, failed === 1 ? 'One picture could not be added.' : `${failed} pictures could not be added.`);
	else state.state = 'done';
}

/**
 * Changes the draft as it is now on the hub. `edit` is told when a write before this one may have
 * gone through unnoticed. Answers false, with the job stopped, when the draft is gone or Casey
 * stopped the job meanwhile.
 */
async function write(state: VideoPostState, tools: VideoTools, save: () => Promise<void>, edit: (doc: Doc, again: boolean) => Doc): Promise<boolean> {
	const doc = await opened(state, tools);
	if (!doc) return false;
	const again = !!state.writing;
	state.writing = true;
	await save();
	const next = edit(doc, again);
	if (!running(state)) return false;
	if (next !== doc) await tools.merge(changesSince(next, doc));
	state.writing = false;
	return true;
}

async function opened(state: VideoPostState, tools: VideoTools): Promise<Doc | null> {
	const bytes = await tools.read();
	const doc = bytes && openDraft(bytes);
	if (doc && doc.deleted !== true) return running(state) ? doc : null;
	if (running(state)) state.state = 'stopped';
	return null;
}

async function begin(state: VideoPostState, tools: VideoTools) {
	const { duration, sound, size } = await tools.facts();
	const doc = await opened(state, tools);
	if (!doc) return;
	state.head = videoPlace(doc, state.video);
	state.duration = duration;
	state.sound = sound;
	state.size = size;
	if (!sound) state.moments = silentMoments(duration);
}

/** Moments spread evenly over a video with nothing said in it. */
export function silentMoments(duration: number): Moment[] {
	const count = Math.min(SILENT_MOST, Math.max(1, Math.round(duration / SILENT_EVERY)));
	return Array.from({ length: count }, (_, index) => ({ at: ((index + 0.5) * duration) / count, said: '', picture: 'waiting' as const, tries: 0 }));
}

async function listen(state: VideoPostState, tools: VideoTools, save: () => Promise<void>) {
	const duration = state.duration!, from = state.heard;
	const heard = (await tools.hear(from, Math.min(WINDOW, duration - from)))
		.map((one) => ({ ...one, start: one.start + from, end: Math.min(one.end + from, duration) }));
	const before = [state.moments.at(-1)?.said ?? '', ...state.rest.map((one) => one.text)].join(' ');
	const { kept, next } = settleWindow(withoutRepeat(heard, before), from, duration);
	// The last instant of a video is too short to cut a piece of sound from.
	const all = next >= duration - 0.5;
	const { done, rest } = paragraphs([...state.rest, ...kept], all);
	const moments: Moment[] = done.map((one) => ({ at: Math.min((one.start + one.end) / 2, Math.max(0, duration - 0.3)), said: one.text, picture: 'waiting', tries: 0 }));
	if (moments.length) {
		const written = await write(state, tools, save, (doc, again) => {
			let after = placeBefore(state, state.moments.length);
			for (const moment of moments) {
				const text = plainMarkdown(moment.said);
				const there = again ? findLine(doc, text) : undefined;
				if (there) moment.words = there;
				else ({ doc, place: moment.words } = addBlock(doc, text, after, tools.now()));
				after = moment.words;
				if (state.layout !== 'beside') continue;
				const divider = there && dividerAfter(doc, there);
				if (divider) moment.divider = divider;
				else ({ doc, place: moment.divider } = addBlock(doc, DIVIDER, after, tools.now()));
				after = moment.divider;
			}
			return doc;
		});
		if (!written) return;
	}
	state.moments.push(...moments);
	state.rest = rest;
	state.heard = all ? duration : next;
	if (all && !state.moments.length) state.moments = silentMoments(duration);
}

/** The block a moment's own follows: the last one of the moment before it, or the video. */
function placeBefore(state: VideoPostState, index: number): Place | undefined {
	for (let at = index - 1; at >= 0; at--) {
		const place = state.moments[at].divider ?? state.moments[at].figure ?? state.moments[at].words;
		if (place) return place;
	}
	return state.head;
}

async function illustrate(state: VideoPostState, tools: VideoTools, save: () => Promise<void>, captioning?: (caption: AwaitedCaption) => void): Promise<Next> {
	const waiting = state.moments.filter((one) => one.picture === 'waiting').slice(0, AT_ONCE);
	// Taken together, since each one reads the whole video; described in order, since each is compared with the one before.
	const frames = await Promise.allSettled(waiting.map((one) => tools.frame(one.at)));
	let next: Next = 'on';
	for (const [index, moment] of waiting.entries()) {
		if (!running(state)) return 'over';
		try {
			const frame = frames[index];
			if (frame.status === 'rejected') throw frame.reason;
			await addPicture(state, tools, save, moment, frame.value, captioning);
		} catch (cause) {
			next = 'wait';
			if (++moment.tries >= TRIES) moment.picture = 'failed';
			console.error(JSON.stringify({ event: 'video_post_picture_trouble', at: Math.round(moment.at), tries: moment.tries, reason: reasonOf(cause) }));
		}
		await save();
	}
	return next;
}

async function addPicture(state: VideoPostState, tools: VideoTools, save: () => Promise<void>, moment: Moment, picture: Picture, captioning?: (caption: AwaitedCaption) => void) {
	const previous = state.last && { picture: await tools.kept(state.last.address), caption: state.last.caption };
	const description = await tools.describe(picture, moment.said, previous, (text) => captioning?.({ at: moment.at, text, by: tools.author }));
	if (previous && description.same) {
		if (await joinBefore(state, tools, save, moment)) moment.picture = 'left out';
		return;
	}
	const address = await tools.keep(picture), size = parseImageSize(picture.data);
	// With nothing said there are no words to sit beside.
	const beside = state.layout === 'beside' && !!moment.words;
	const figure = figureMarkdown(state.video, moment.at, address, description, tools.author, size, beside ? besideAlign(size ?? state.size) : 'full');
	let added = true;
	const written = await write(state, tools, save, (doc) => {
		// Its link tells a picture that went in before the answer was lost, whichever was written since.
		const there = findLine(doc, `<a href="${momentAddress(state.video, moment.at)}">`);
		if (there) { moment.figure = there; return doc; }
		// A paragraph deleted since it was written takes its picture with it.
		if (moment.words && isGone(doc, moment.words)) { added = false; return moment.divider ? removeBlock(doc, moment.divider, DIVIDER, tools.now()) : doc; }
		const put = beside ? addBlockBefore(doc, figure, moment.words!, tools.now()) : addBlock(doc, figure, moment.words ?? placeBefore(state, state.moments.indexOf(moment)), tools.now());
		moment.figure = put.place;
		return put.doc;
	});
	if (!written) return;
	moment.picture = added ? 'added' : 'left out';
	if (added) state.last = { address, caption: description.caption };
}

/** Words shown with the picture before them go beside it too: the divider between them is taken out. */
async function joinBefore(state: VideoPostState, tools: VideoTools, save: () => Promise<void>, moment: Moment): Promise<boolean> {
	const before = state.moments[state.moments.indexOf(moment) - 1];
	if (!moment.words || !before?.divider || !['added', 'left out'].includes(before.picture)) return true;
	const { divider } = before;
	if (!await write(state, tools, save, (doc) => removeBlock(doc, divider, DIVIDER, tools.now()))) return false;
	before.divider = undefined;
	return true;
}
