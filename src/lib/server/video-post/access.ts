/** How the site's pages and endpoints reach a draft's video job. */
import type { PostLayout } from '../../video-layout';
import type { VideoPostStatus } from '../../video-post';
import type { PublishingEnvironment } from '../publishing/config';
import { hubConfig } from '../publishing/drafts-hub-config';

export interface VideoPostBackend {
	status(): Promise<VideoPostStatus | null>;
	follow(): Promise<ReadableStream<Uint8Array>>;
	start(draft: string, video: string, layout?: PostLayout): Promise<VideoPostStatus>;
	stop(): Promise<VideoPostStatus | null>;
}

/** Whether a video can be turned into a post here: it takes the drafts hub, Media Transformations, Workers AI and the job's object. */
export const videoPostsEnabled = (env: (PublishingEnvironment & { AI?: unknown }) | undefined) =>
	!!(env?.VIDEO_POSTS && env.MEDIA && env.AI && env.PUBLISHING_MEDIA && hubConfig(env));

/** The job of one draft on the drafts hub, by the draft's id. */
export function videoPostJob(env: PublishingEnvironment, draft: string): VideoPostBackend {
	const jobs = env.VIDEO_POSTS!;
	return jobs.get(jobs.idFromName(draft.toUpperCase()) as never) as VideoPostBackend;
}
