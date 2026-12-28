import { embeddedVideo } from './embedded-video';

/** What a timeline follows and moves: a video element, or a YouTube or Vimeo player made to act like one. */
export type Film = Pick<HTMLVideoElement, 'currentTime' | 'duration' | 'paused' | 'ended' | 'addEventListener' | 'removeEventListener'>;

/** What a player said: only what changed. */
export interface PlayerNews {
	time?: number;
	duration?: number;
	playing?: boolean;
	ended?: boolean;
	rate?: number;
	/** It is listening, so a jump asked for earlier can be made. */
	ready?: boolean;
}

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

/** Reads a message from YouTube's player (what its iframe API gets: `infoDelivery` with the parts that changed). */
export function youtubeNews(data: unknown): PlayerNews | undefined {
	const message = parsed(data);
	if (!message) return undefined;
	if (message.event === 'onReady') return { ready: true };
	if (message.event !== 'infoDelivery' && message.event !== 'initialDelivery') return undefined;
	const info = (message.info ?? {}) as Record<string, unknown>;
	const state = number(info.playerState);
	return {
		ready: true,
		time: number(info.currentTime),
		// Zero until it knows.
		duration: number(info.duration) || undefined,
		rate: number(info.playbackRate),
		...(state === undefined ? {} : { playing: state === 1, ended: state === 0 })
	};
}

/** Reads a message from Vimeo's player (its player.js protocol). */
export function vimeoNews(data: unknown): PlayerNews | undefined {
	const message = parsed(data);
	if (!message) return undefined;
	if (message.method === 'getDuration') return { ready: true, duration: number(message.value) || undefined };
	const said = (message.data ?? {}) as Record<string, unknown>;
	const at = { time: number(said.seconds), duration: number(said.duration) || undefined };
	if (message.event === 'ready') return { ready: true };
	if (message.event === 'timeupdate' || message.event === 'seeked') return at;
	if (message.event === 'play') return { ...at, playing: true, ended: false };
	if (message.event === 'pause') return { ...at, playing: false };
	if (message.event === 'ended') return { ...at, playing: false, ended: true };
	return undefined;
}

function parsed(data: unknown): Record<string, unknown> | undefined {
	try {
		const message = typeof data === 'string' ? JSON.parse(data) : data;
		return message && typeof message === 'object' ? message : undefined;
	} catch {
		return undefined;
	}
}

const PLAYERS = {
	youtube: {
		news: youtubeNews,
		// It answers nobody until told someone listens.
		hello: [{ event: 'listening', id: 'timelens', channel: 'widget' }],
		seek: (to: number) => ({ event: 'command', func: 'seekTo', args: [to, true] })
	},
	vimeo: {
		news: vimeoNews,
		hello: [...['timeupdate', 'seeked', 'play', 'pause', 'ended'].map((value) => ({ method: 'addEventListener', value })), { method: 'getDuration' }],
		seek: (to: number) => ({ method: 'setCurrentTime', value: to })
	}
};

/** A YouTube or Vimeo player as a `Film`, spoken to by messages with none of their scripts on the page. */
export class EmbedPlayer extends EventTarget implements Film {
	duration = NaN;
	paused = true;
	ended = false;
	#time = 0;
	/** When `#time` was so, to tell the time between messages, which come a few times a second. */
	#since = 0;
	#rate = 1;
	#ready = false;
	#waiting: number | undefined;
	#frame: HTMLIFrameElement;
	#origin: string;
	#player: (typeof PLAYERS)[keyof typeof PLAYERS];
	#asking: ReturnType<typeof setInterval> | undefined;

	private constructor(frame: HTMLIFrameElement, site: keyof typeof PLAYERS) {
		super();
		this.#frame = frame;
		this.#origin = new URL(frame.src).origin;
		this.#player = PLAYERS[site];
		addEventListener('message', this.#hear);
		frame.addEventListener('load', this.#ask);
		this.#ask();
	}

	static of(frame: HTMLIFrameElement): EmbedPlayer | undefined {
		const video = embeddedVideo(frame.src);
		return video && new EmbedPlayer(frame, video.site);
	}

	get currentTime(): number {
		const passed = this.paused ? 0 : ((performance.now() - this.#since) / 1000) * this.#rate;
		return Math.min(this.#time + passed, this.duration || Infinity);
	}

	set currentTime(to: number) {
		this.#set(to);
		if (this.#ready) this.#say(this.#player.seek(to));
		else this.#waiting = to;
	}

	close(): void {
		clearInterval(this.#asking);
		removeEventListener('message', this.#hear);
		this.#frame.removeEventListener('load', this.#ask);
	}

	#set(time: number): void {
		this.#time = time;
		this.#since = performance.now();
	}

	/** A player that isn't there yet doesn't hear, so it is asked until it answers, for a while after it loads. */
	#ask = (): void => {
		clearInterval(this.#asking);
		let left = 40;
		const ask = () => {
			if (this.#ready || left-- <= 0) return clearInterval(this.#asking);
			for (const message of this.#player.hello) this.#say(message);
		};
		this.#asking = setInterval(ask, 250);
	};

	#say(message: object): void {
		// Until its page has loaded the frame is still this site's empty one, which the browser would warn about.
		this.#frame.contentWindow?.postMessage(JSON.stringify(message), this.#origin);
	}

	#hear = (event: MessageEvent): void => {
		if (event.source !== this.#frame.contentWindow || event.origin !== this.#origin) return;
		const news = this.#player.news(event.data);
		if (!news) return;
		const wasPaused = this.paused;
		if (news.time !== undefined) this.#set(news.time);
		else if (news.playing !== undefined) this.#set(this.currentTime);
		if (news.duration !== undefined) this.duration = news.duration;
		if (news.rate !== undefined) this.#rate = news.rate;
		if (news.playing !== undefined) this.paused = !news.playing;
		if (news.ended !== undefined) this.ended = news.ended;
		if (news.ready && !this.#ready) {
			this.#ready = true;
			for (const message of this.#player.hello) this.#say(message);
			if (this.#waiting !== undefined) this.#say(this.#player.seek(this.#waiting));
			this.#waiting = undefined;
		}
		this.dispatchEvent(new Event(wasPaused === this.paused ? 'timeupdate' : this.paused ? 'pause' : 'play'));
	};
}
