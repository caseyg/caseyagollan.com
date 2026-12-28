<script lang="ts">
	import { untrack } from 'svelte';
	import { Button, ProgressBar, Row, RowList } from '$lib/components/ui';
	import { clock, hasMoments, isRunning, type PostVideo, type VideoPostStatus } from '$lib/video-post';

	interface Props {
		/** The post's uploaded videos (`postVideos`). */
		videos: PostVideo[];
		/** The post as written: a video it already links to moments of isn't offered again. */
		markdown: string;
		/** The open draft on the drafts hub, if there is one yet. */
		draft?: string;
		csrf: string;
		/** Saves the post as a draft open live, and answers its id, or nothing when it couldn't. */
		ready: () => Promise<string | undefined>;
		disabled?: boolean;
		/** How far a job has got, given instead of asked for, as in Storybook. */
		status?: VideoPostStatus;
		/** Told how far a job has got each time that is asked, and nothing once there is none. */
		onstatus?: (status: VideoPostStatus | undefined) => void;
	}

	let { videos, markdown, draft, csrf, ready, disabled = false, status: given, onstatus }: Props = $props();

	const EVERY = 3000;
	let asked = $state<VideoPostStatus>();
	let starting = $state('');
	let error = $state('');
	/** Videos finished while this page was open, whose words may still be on their way here. */
	let finished = $state<string[]>([]);
	const status = $derived(given ?? asked);
	const busy = $derived(!!starting || isRunning(status));

	$effect(() => { onstatus?.(status); });

	async function ask(init?: { body: object }): Promise<void> {
		const response = init
			? await fetch('/api/drafts/video', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify(init.body) })
			: await fetch(`/api/drafts/video?draft=${encodeURIComponent(draft ?? '')}`, { cache: 'no-store' });
		const answer = await response.json().catch(() => ({})) as { status?: VideoPostStatus | null; error?: string };
		if (!response.ok) throw new Error(answer.error ?? 'The video could not be turned into a post.');
		if (answer.status?.state === 'done' && isRunning(asked)) finished.push(answer.status.video);
		asked = answer.status ?? undefined;
	}

	// The job goes on without this page, so a draft opened again takes up where it has got to.
	const watched = $derived(!given && videos.length ? draft : undefined);
	$effect(() => {
		if (!watched) return;
		untrack(() => { void ask().catch(() => {}); });
	});
	$effect(() => {
		if (given || !isRunning(status)) return;
		const timer = setInterval(() => { void ask().catch(() => { /* Asked again in a moment. */ }); }, EVERY);
		return () => clearInterval(timer);
	});

	async function start(video: string) {
		error = '';
		starting = video;
		try {
			const id = await ready();
			if (id) await ask({ body: { draft: id, video } });
		} catch (cause) { error = cause instanceof Error ? cause.message : 'The video could not be turned into a post.'; }
		finally { starting = ''; }
	}
	async function stop() {
		try { await ask({ body: { draft, stop: true } }); }
		catch (cause) { error = cause instanceof Error ? cause.message : 'It could not be stopped.'; }
	}

	interface Line extends PostVideo { title: string; detail?: string; /** What its button says; without one the job is under way. */ offer?: string; /** How far along, where that is known. */ value?: number }
	/** What each video's row says and offers; nothing for one already turned into a post. */
	const rows = $derived(videos.flatMap((video, index): Line[] => {
		const title = video.name || (videos.length > 1 ? `Video ${index + 1}` : 'Video');
		const now = status?.video === video.url ? status : undefined;
		if (starting === video.url || now?.state === 'starting') return [{ ...video, title, detail: 'Starting' }];
		if (now?.state === 'words') return [{ ...video, title, detail: `Transcribing, ${clock(now.done)} of ${clock(now.of)}`, value: now.done / now.of }];
		if (now?.state === 'pictures') return [{ ...video, title, detail: `Captioning pictures, ${now.done} of ${now.of}`, value: now.done / Math.max(1, now.of) }];
		if (now?.state === 'failed') return [{ ...video, title, detail: error || now.message, offer: 'Try again' }];
		if (now?.state === 'stopped') return [{ ...video, title, detail: error || 'Stopped', offer: 'Carry on' }];
		if (hasMoments(markdown, video.url) || finished.includes(video.url)) return [];
		return [{ ...video, title, detail: error || undefined, offer: 'Turn into a post' }];
	}));
</script>

<!--
	Under a post being written that holds an uploaded video: a button that has the video's words and
	captioned pictures written into the draft, and how far that has got.
-->
{#if rows.length}
	<RowList label="Videos in this post">
		{#each rows as row (row.url)}
			<Row title={row.title} detail={row.detail}>
				{#snippet action()}
					{#if row.offer}<Button icon="sparkle" disabled={disabled || busy} onclick={() => start(row.url)}>{row.offer}</Button>
					{:else if starting !== row.url}<Button variant="quiet" onclick={stop}>Stop</Button>{/if}
				{/snippet}
				{#snippet below()}{#if !row.offer}<ProgressBar label="Turning the video into a post" value={row.value} />{/if}{/snippet}
			</Row>
		{/each}
	</RowList>
{/if}
