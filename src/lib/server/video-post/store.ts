/**
 * The Durable Object that turns an uploaded video into a post, one per draft. It works in its
 * alarm, a step at a time (`job.ts`), so the work goes on with the composer closed and carries on
 * after a deploy. It has no route: `/api/drafts/video` asks it for the signed-in owner.
 */
import { DurableObject } from 'cloudflare:workers';
import type { PublishingEnvironment } from '../publishing/config';
import type { VideoPostStatus } from '../../video-post';
import type { PostLayout } from '../../video-layout';
import { Followers } from './followers';
import type { VideoPostState } from './job';

export interface VideoPostEnv extends PublishingEnvironment {
	AI?: { run(model: string, input: never): Promise<unknown> };
}
interface Job { draft: string; state: VideoPostState }

/** Milliseconds before a step that failed is tried again. */
const WAIT = 8_000;
/** How long a job that is over is remembered, so the composer can still say how it ended. */
const FORGET = 7 * 24 * 60 * 60 * 1000;

export class VideoPostJob extends DurableObject<VideoPostEnv> {
	/** The one copy everything here changes, so a stop is seen by the step under way. */
	private job: Job | undefined;

	constructor(ctx: DurableObjectState, env: VideoPostEnv) {
		super(ctx, env);
		void ctx.blockConcurrencyWhile(async () => { this.job = await ctx.storage.get<Job>('job'); });
	}

	/** Loaded when first needed: the job's code brings Automerge with it, which the Worker's start shouldn't wait for. */
	private readonly code = () => import('./job');
	private readonly followers = new Followers();
	private readonly save = async () => {
		if (!this.job) return;
		await this.ctx.storage.put('job', this.job);
		this.followers.tell({ status: await this.status() });
	};

	async status(): Promise<VideoPostStatus | null> {
		return this.job ? (await this.code()).statusOf(this.job.state) : null;
	}

	/** How far the job is, and everything it does from then on, until it is over: a line of JSON each (`VideoPostNews`). */
	async follow(): Promise<ReadableStream<Uint8Array>> {
		const stream = this.followers.join({ status: await this.status() });
		if (this.job?.state.state !== 'running') this.followers.close();
		return stream;
	}

	/** Starts on a video, or carries on with one that stopped. A job under way on another video of the draft is left to finish. */
	async start(draft: string, video: string, layout?: PostLayout): Promise<VideoPostStatus> {
		const { newState, resume, statusOf } = await this.code();
		const state = this.job?.state;
		if (state?.state !== 'running') {
			if (state?.video === video && state.state !== 'done') resume(state);
			else this.job = { draft, state: newState(video, layout) };
			await this.save();
			await this.ctx.storage.setAlarm(Date.now());
		}
		return statusOf(this.job!.state);
	}

	async stop(): Promise<VideoPostStatus | null> {
		if (this.job?.state.state === 'running') { this.job.state.state = 'stopped'; await this.save(); }
		return this.status();
	}

	async alarm(): Promise<void> {
		const job = this.job;
		if (!job) return;
		if (job.state.state !== 'running') { this.job = undefined; await this.ctx.storage.deleteAll(); return; }
		const { step, statusOf } = await this.code();
		let tools: Awaited<ReturnType<typeof this.tools>>;
		try { tools = await this.tools(job); }
		catch (cause) {
			job.state.state = 'failed';
			job.state.message = cause instanceof Error ? cause.message : undefined;
			await this.save();
			this.followers.close();
			await this.ctx.storage.setAlarm(Date.now() + FORGET);
			return;
		}
		const next = await step(job.state, tools, this.save, (caption) => this.followers.tell({ caption }));
		if (next === 'over') console.log(JSON.stringify({ event: 'video_post_over', state: statusOf(job.state).state, seconds: Math.round(job.state.duration ?? 0), pictures: job.state.moments.filter((one) => one.picture === 'added').length }));
		if (job.state.state !== 'running') this.followers.close();
		// Asked to carry on while this step was ending: that alarm stands.
		if (next === 'over' && job.state.state === 'running') return;
		await this.ctx.storage.setAlarm(Date.now() + (next === 'on' ? 0 : next === 'wait' ? WAIT : FORGET));
	}

	private async tools({ draft, state }: Job) {
		const [{ videoTools }, { publishingConfig }, { hubConfig }] = await Promise.all([import('./tools'), import('../publishing/config'), import('../publishing/drafts-hub-config')]);
		const publishing = publishingConfig(this.env), hub = hubConfig(this.env);
		const { MEDIA: media, AI: ai, IMAGES: images, PUBLISHING_MEDIA: bucket } = this.env;
		if (!publishing || !hub || !media || !ai || !bucket) throw new Error('Turning videos into posts is not set up here');
		return videoTools({ publishing, hub, media, ai, images, bucket, draft, video: state.video });
	}
}
