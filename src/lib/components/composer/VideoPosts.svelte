<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Button, ProgressBar, Row, RowList, SegmentedPill } from '$lib/components/ui';
	import { mediaSize } from '$lib/media-sizes';
	import { arrangePost, postLayout, rememberedLayout, rememberLayout, type PostLayout } from '$lib/video-layout';
	import { clock, hasMoments, isRunning, type AwaitedCaption, type PostVideo, type VideoPostNews, type VideoPostStatus } from '$lib/video-post';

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
		/** Given the post with a video's pictures set another way. */
		onarrange?: (markdown: string) => void;
		/** Opens the trimmer on a video. Leave out where there is none. */
		ontrim?: (video: string) => void;
		disabled?: boolean;
		/** How far a job has got, given instead of asked for, as in Storybook. */
		status?: VideoPostStatus;
		/** Told how far a job has got each time that changes, and nothing once there is none. */
		onstatus?: (status: VideoPostStatus | undefined) => void;
		/** Told the caption being written, each time it is longer, and nothing once it is in the post. */
		oncaption?: (caption: AwaitedCaption | undefined) => void;
	}

	let { videos, markdown, draft, csrf, ready, disabled = false, status: given, onstatus, oncaption, onarrange, ontrim }: Props = $props();

	/** Milliseconds before a job is asked about again after its news broke off. */
	const AGAIN = 3000;
	let asked = $state<VideoPostStatus>();
	let starting = $state('');
	let error = $state('');
	/** Videos finished while this page was open, whose words may still be on their way here. */
	let finished = $state<string[]>([]);
	/** How the next post's pictures are set. */
	let chosen = $state<PostLayout>('stacked');
	onMount(() => { chosen = rememberedLayout(); });
	const LAYOUTS = [{ value: 'stacked', label: 'Stacked' }, { value: 'beside', label: 'Side by side' }];
	const status = $derived(given ?? asked);
	const running = $derived(isRunning(status));
	const busy = $derived(!!starting || running);

	$effect(() => { onstatus?.(status); });

	async function ask(init?: { body: object }): Promise<void> {
		const response = init
			? await fetch('/api/drafts/video', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify(init.body) })
			: await fetch(`/api/drafts/video?draft=${encodeURIComponent(draft ?? '')}`, { cache: 'no-store' });
		const answer = await response.json().catch(() => ({})) as { status?: VideoPostStatus | null; error?: string };
		if (!response.ok) throw new Error(answer.error ?? 'The video could not be turned into a post.');
		know(answer.status ?? undefined);
	}
	function know(next: VideoPostStatus | undefined) {
		if (next?.state === 'done' && isRunning(asked)) finished.push(next.video);
		asked = next;
	}
	/** Reads the job's news as it happens, until it is over. */
	async function follow(signal: AbortSignal) {
		const response = await fetch(`/api/drafts/video?draft=${encodeURIComponent(draft ?? '')}&follow`, { cache: 'no-store', signal });
		if (!response.ok || !response.body) throw new Error('The job could not be followed.');
		const reader = response.body.getReader(), decoder = new TextDecoder();
		let rest = '';
		for (;;) {
			const { done, value } = await reader.read();
			if (done) return;
			const lines = (rest + decoder.decode(value, { stream: true })).split('\n');
			rest = lines.pop()!;
			for (const line of lines) {
				const news = JSON.parse(line) as VideoPostNews;
				if ('caption' in news) oncaption?.(news.caption);
				else { know(news.status ?? undefined); oncaption?.(undefined); }
			}
		}
	}

	// The job goes on without this page, so a draft opened again takes up where it has got to.
	const watched = $derived(!given && videos.length ? draft : undefined);
	$effect(() => {
		if (!watched) return;
		untrack(() => { void ask().catch(() => {}); });
	});
	$effect(() => {
		if (given || !running || !draft) return;
		const stop = new AbortController();
		let timer: ReturnType<typeof setTimeout>;
		// The news breaks off when the site is deployed or the network is lost: taken up again from where the job is by then.
		const go = () => void follow(stop.signal).catch(() => {}).then(() => {
			if (stop.signal.aborted) return;
			oncaption?.(undefined);
			timer = setTimeout(go, AGAIN);
		});
		go();
		return () => { stop.abort(); clearTimeout(timer); untrack(() => oncaption?.(undefined)); };
	});

	async function start(video: string) {
		error = '';
		starting = video;
		try {
			const id = await ready();
			if (id) await ask({ body: { draft: id, video, layout: chosen } });
		} catch (cause) { error = cause instanceof Error ? cause.message : 'The video could not be turned into a post.'; }
		finally { starting = ''; }
	}
	async function stop() {
		try { await ask({ body: { draft, stop: true } }); }
		catch (cause) { error = cause instanceof Error ? cause.message : 'It could not be stopped.'; }
	}

	/** Picks a layout: for the post to be made, or for the one already made from this video. */
	function lay(video: string, made: boolean, layout: PostLayout) {
		chosen = layout;
		rememberLayout(layout);
		if (made) onarrange?.(arrangePost(markdown, video, layout, mediaSize));
	}

	interface Line extends PostVideo { title: string; detail?: string; /** What its button says; without one the job is under way. */ offer?: string; /** How far along, where that is known. */ value?: number; /** The post is made: how its pictures are set, which can still be changed. */ made?: PostLayout }
	/** What each video's row says and offers; for one already turned into a post, only how its pictures are set. */
	const rows = $derived(videos.flatMap((video, index): Line[] => {
		const title = video.name || (videos.length > 1 ? `Video ${index + 1}` : 'Video');
		const now = status?.video === video.url ? status : undefined;
		if (starting === video.url || now?.state === 'starting') return [{ ...video, title, detail: 'Starting' }];
		if (now?.state === 'words') return [{ ...video, title, detail: `Transcribing, ${clock(now.done)} of ${clock(now.of)}`, value: now.done / now.of }];
		if (now?.state === 'pictures') return [{ ...video, title, detail: `Captioning pictures, ${now.done} of ${now.of}`, value: now.done / Math.max(1, now.of) }];
		if (now?.state === 'failed') return [{ ...video, title, detail: error || now.message, offer: 'Try again' }];
		if (now?.state === 'stopped') return [{ ...video, title, detail: error || 'Stopped', offer: 'Carry on' }];
		if (hasMoments(markdown, video.url) || finished.includes(video.url)) {
			const made = onarrange && postLayout(markdown, video.url);
			return made ? [{ ...video, title, made }] : [];
		}
		return [{ ...video, title, detail: error || undefined, offer: 'Turn into a post' }];
	}));
</script>

<!--
	Under a post being written that holds an uploaded video: a button that has the video's words and
	captioned pictures written into the draft, how far that has got, and whether each picture goes
	under its paragraph or beside it, before and after.
-->
{#snippet layouts(video: string, made: boolean, value: PostLayout)}
	<SegmentedPill size="sm" label="Pictures" segments={LAYOUTS} {value} onValueChange={(layout) => lay(video, made, layout as PostLayout)} />
{/snippet}

{#if rows.length}
	<RowList label="Videos in this post">
		{#each rows as row (row.url)}
			<Row title={row.title} detail={row.detail}>
				{#snippet action()}
					{#if ontrim && (row.made || row.offer)}<Button variant="quiet" icon="scissors" disabled={disabled || busy} onclick={() => ontrim(row.url)}>Trim</Button>{/if}
					{#if row.made}{@render layouts(row.url, true, row.made)}
					{:else if row.offer}<Button icon="sparkle" disabled={disabled || busy} onclick={() => start(row.url)}>{row.offer}</Button>
					{:else if starting !== row.url}<Button variant="quiet" onclick={stop}>Stop</Button>{/if}
				{/snippet}
				{#snippet below()}
					{#if row.offer === 'Turn into a post'}{@render layouts(row.url, false, chosen)}
					{:else if !row.offer && !row.made}<ProgressBar label="Turning the video into a post" value={row.value} />{/if}
				{/snippet}
			</Row>
		{/each}
	</RowList>
{/if}
