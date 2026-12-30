<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { SHORTEST, aroundTalking, betweenWords, exactClock, isAll, uploadedFile, type Sound, type Trim } from '$lib/video-trim';
	import Button from './Button.svelte';
	import MediaDialog from './MediaDialog.svelte';
	import ProgressBar from './ProgressBar.svelte';
	import SegmentedPill from './SegmentedPill.svelte';
	import Spinner from './Spinner.svelte';
	import Switch from './Switch.svelte';
	import Waveform from './Waveform.svelte';

	interface Props {
		open?: boolean;
		/** The video to trim. */
		src: string;
		/** The trim to start from; without one, from just before the first words to just after the last. */
		trim?: Trim;
		/** Done: given the shorter file, or null when the whole video was left. The dialog waits for it, and says so when it fails; `signal` aborts when it is closed first. */
		onsave: (trimmed: File | null, trim: Trim, length: number, sending: { signal: AbortSignal; onprogress: (part: number) => void }) => unknown;
	}

	let { open = $bindable(false), src, trim: given, onsave }: Props = $props();

	/** Seconds the close look shows, a press of a nudge button moves, and playing up to the end begins before it. */
	const CLOSE = 6;
	const NUDGE = 0.05;
	const RUN_UP = 3;

	let film = $state<{ file: File; url: string }>();
	let sound = $state.raw<Sound>();
	/** The sound was read, or there is none to read. */
	let listened = $state(false);
	let length = $state(0);
	let trim = $state<Trim>({ start: 0, end: 0 });
	let active = $state<'start' | 'end'>('start');
	/** Cuts keep to where nobody is talking. */
	let gently = $state(true);
	let time = $state(0);
	/** The middle of the close look, which stays while a cut is dragged in it. */
	let middle = $state(0);
	let playing = $state(false);
	let busy = $state(false);
	let saving = $state(false);
	let progress = $state<number>();
	let error = $state('');
	let player: HTMLVideoElement | undefined = $state();
	let whole = $state<Waveform>();
	let stopping: AbortController | undefined;

	const ready = $derived(!!film && length > 0 && listened);
	const pauses = $derived(sound?.pauses ?? []);
	const talk = $derived(pauses.length > 1);
	const talking = $derived(aroundTalking(pauses, length));
	const all = $derived(isAll(trim, length));

	async function read(address: string): Promise<File> {
		const kept = uploadedFile(address);
		if (kept) return kept;
		const ask = async (cache: RequestCache) => {
			const response = await fetch(address, { cache, credentials: 'same-origin' });
			if (!response.ok) throw new Error(String(response.status));
			const blob = await response.blob();
			return new File([blob], address.split(/[?#]/)[0].split('/').pop() || 'video', { type: blob.type });
		};
		// One the page's player holds a part of, without leave to read it, is asked for again.
		return ask('default').catch(() => ask('reload'));
	}

	// The film stays drawn while the dialog fades out, so it is let go of when the next one opens.
	function forget() {
		if (film) URL.revokeObjectURL(film.url);
		film = undefined;
	}
	onDestroy(() => { stopping?.abort(); forget(); });

	$effect(() => {
		if (!open || !src) return;
		let current = true;
		untrack(() => {
			forget();
			sound = undefined;
			listened = playing = busy = false;
			length = time = 0;
			active = 'start';
			gently = true;
			error = '';
		});
		void (async () => {
			try {
				const file = await read(src);
				if (!current) return;
				film = { file, url: URL.createObjectURL(file) };
				const { videoSound } = await import('$lib/video-sound');
				const found = await videoSound(file);
				if (!current) return;
				sound = found;
				listened = true;
			} catch { if (current) error = 'This video could not be opened.'; }
		})();
		return () => { current = false; stopping?.abort(); player?.pause(); };
	});

	// Once both the film and its sound are known.
	$effect(() => {
		if (!ready) return;
		untrack(() => {
			trim = given ? { start: given.start, end: Math.min(given.end, length) } : talking;
			go(trim.start);
			middle = trim.start;
		});
	});

	/** Shows a moment, without playing on from it. */
	function go(to: number) {
		player?.pause();
		time = to;
		// Past the last frame there is nothing to show.
		if (player) player.currentTime = Math.min(to, Math.max(0, length - 0.05));
	}

	function move(end: 'start' | 'end', to: number, way?: 1 | -1) {
		if (busy) return;
		const placed = gently && talk ? betweenWords(to, pauses, way) : to;
		const next = end === 'start' ? Math.min(Math.max(0, placed), trim.end - SHORTEST) : Math.max(Math.min(length, placed), trim.start + SHORTEST);
		if (active !== end) { active = end; middle = next; }
		trim[end] = next;
		go(next);
	}
	const rest = () => { middle = trim[active]; };
	function nudge(way: 1 | -1) { move(active, trim[active] + way * NUDGE, way); rest(); }
	function pick(end: 'start' | 'end') { active = end; go(trim[end]); rest(); }
	function set(next: Trim) { trim = { ...next }; go(trim[active]); rest(); }
	function choose(on: boolean) {
		gently = on;
		if (!on || !talk) return;
		set({ start: betweenWords(trim.start, pauses), end: betweenWords(trim.end, pauses) });
	}

	/** Plays what is kept: on from where it is, or up to the end when it stands there. */
	function play() {
		if (!player) return;
		if (playing) { player.pause(); return; }
		if (time >= trim.end - 0.05) time = Math.max(trim.start, trim.end - RUN_UP);
		else if (time < trim.start) time = trim.start;
		player.currentTime = time;
		void player.play().catch(() => {});
	}
	$effect(() => {
		if (!playing || !player) return;
		const shown = player;
		let next = 0;
		const follow = () => {
			time = shown.currentTime;
			if (time >= trim.end) { shown.pause(); time = trim.end; return; }
			next = requestAnimationFrame(follow);
		};
		next = requestAnimationFrame(follow);
		return () => cancelAnimationFrame(next);
	});

	async function done() {
		if (!film || !ready || busy) return;
		player?.pause();
		busy = true;
		error = '';
		saving = false;
		progress = undefined;
		const chosen = $state.snapshot(trim), stop = (stopping = new AbortController());
		try {
			let file: File | null = null;
			if (!isAll(chosen, length)) {
				const { cutVideo } = await import('$lib/video-cut');
				file = await cutVideo(film.file, chosen, (part) => { progress = part; }, stop.signal);
			}
			stop.signal.throwIfAborted();
			saving = true;
			progress = undefined;
			await onsave(file, chosen, length, { signal: stop.signal, onprogress: (part) => { progress = part; } });
			stop.signal.throwIfAborted();
			open = false;
		} catch (cause) { if (!stop.signal.aborted) error = cause instanceof Error && cause.message ? cause.message : 'The video could not be trimmed.'; }
		finally { if (stopping === stop) busy = false; }
	}
</script>

<!--
	Trims a video's start and end by its sound. The upper waveform is the whole video, the lower one
	six seconds around the cut being moved. Cuts keep to the pauses unless told not to, and the
	picture shows the frame at the cut. Open it from code with `bind:open`.
-->
<MediaDialog bind:open title="Trim" {error} waiting={!ready || busy} ondone={done}>
	<div class="stage">
		{#if film}
			<!-- svelte-ignore a11y_media_has_caption -->
			<video bind:this={player} src={film.url} playsinline preload="auto" onloadedmetadata={() => { length = Number.isFinite(player?.duration) ? player!.duration : 0; }} onplay={() => (playing = true)} onpause={() => (playing = false)} onerror={() => (error = 'This browser can’t play this video.')}></video>
		{/if}
		{#if !ready && !error}<Spinner over label="Opening" />{/if}
	</div>
	<div class="sound" inert={!ready || busy}>
		<Waveform bind:this={whole} peaks={sound?.peaks ?? new Float32Array(Math.round(length * 100))} pauses={talk ? pauses : []} to={length} {trim} {active} time={ready ? time : undefined} disabled={!ready || busy} onmove={move} onrest={rest} onseek={go} />
		<Waveform close peaks={sound?.peaks ?? new Float32Array(Math.round(length * 100))} pauses={talk ? pauses : []} from={middle - CLOSE / 2} to={middle + CLOSE / 2} {trim} {active} time={ready ? time : undefined} disabled={!ready || busy} onhold={end => whole?.focusCut(end)} onmove={move} onrest={rest} />
		<div class="cuts">
			<Button variant="icon" icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} onclick={play} />
			<SegmentedPill size="sm" label="Cut" segments={[{ value: 'start', label: `Start ${exactClock(trim.start)}` }, { value: 'end', label: `End ${exactClock(trim.end)}` }]} value={active} onValueChange={(end) => pick(end as 'start' | 'end')} />
			<span class="nudges">
				<Button variant="icon" icon="chevron-left" label="Earlier" onclick={() => nudge(-1)} />
				<Button variant="icon" icon="chevron-right" label="Later" onclick={() => nudge(1)} />
			</span>
		</div>
	</div>
	{#if busy}<ProgressBar label={saving ? 'Saving' : 'Trimming'} value={progress} />{/if}
	{#snippet tools()}
		{#if talk}<Switch checked={gently} onCheckedChange={choose} disabled={busy}>Between words</Switch>{/if}
		{#if talk && all && !isAll(talking, length)}<Button variant="quiet" disabled={busy} onclick={() => set(talking)}>Only talking</Button>
		{:else if !all}<Button variant="quiet" disabled={busy} onclick={() => set({ start: 0, end: length })}>Whole video</Button>{/if}
	{/snippet}
</MediaDialog>

<style>
	/* The same height whatever the video, so nothing moves when it opens. */
	.stage {
		position: relative;
		block-size: min(38dvh, 24rem);
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
	}

	video {
		display: block;
		inline-size: 100%;
		block-size: 100%;
		object-fit: contain;
	}

	.sound {
		display: grid;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}

	.cuts {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-variant-numeric: tabular-nums;
	}

	.nudges {
		display: flex;
		margin-inline-start: auto;
	}
</style>
