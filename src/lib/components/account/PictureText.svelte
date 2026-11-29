<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Disclosure, Notice, ProgressBar, Row, RowList, Section } from '$lib/components/ui';
	import type { PictureFailures as Failures, PictureReading } from '$lib/source-status';
	import PictureFailures from './PictureFailures.svelte';
	import LikenessProgress from './LikenessProgress.svelte';

	interface Props {
		/** The owner's CSRF token, sent when a reading is asked for. */
		csrf?: string;
		/** Dollars per million tokens the model costs, for the estimate. */
		price?: { input: number; output: number };
		/** Stand-ins for the requests, for stories. */
		load?: () => Promise<PictureReading | 'updating' | null>;
		read?: (count: number) => Promise<PictureReading | 'updating' | null>;
		loadFailures?: () => Promise<Failures | null>;
	}

	let { csrf, price = { input: 0.3, output: 1 }, load, read, loadFailures }: Props = $props();

	const ENDPOINT = '/api/sources';
	/** A first look at how well the model reads, before the rest. */
	const TRIAL = 20;
	let info = $state<PictureReading | null>(null);
	let checked = $state(false);
	// The copy is still on the version before a deploy, for a few minutes after one.
	let updating = $state(false);
	let busy = $state(false);
	let failed = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Which pictures couldn't be fetched: asked once, as it counts every one of them.
	let failures = $state<Failures | null>(null);

	async function requestFailures(): Promise<Failures | null> {
		const response = await fetch(`${ENDPOINT}?pictures=failed`, { credentials: 'same-origin', cache: 'no-store' }).catch(() => null);
		const body = ((await response?.json().catch(() => ({}))) ?? {}) as { failures?: Failures };
		return response?.ok ? body.failures ?? null : null;
	}

	async function request(count?: number): Promise<PictureReading | 'updating' | null> {
		const asking = count !== undefined;
		const response = await fetch(asking ? ENDPOINT : `${ENDPOINT}?pictures`, {
			method: asking ? 'POST' : 'GET',
			credentials: 'same-origin',
			cache: 'no-store',
			...(asking ? { headers: { 'x-csrf-token': csrf ?? '', 'content-type': 'application/json' }, body: JSON.stringify({ read: count }) } : {})
		}).catch(() => null);
		const body = ((await response?.json().catch(() => ({}))) ?? {}) as { pictures?: PictureReading; updating?: boolean };
		if (body.updating) return 'updating';
		return response?.ok ? body.pictures ?? null : null;
	}

	/** While pictures are being read, look again every couple of seconds. */
	function watch() {
		clearTimeout(timer);
		// Vectors are made whether or not a reading was asked for: looked at less often.
		const vectors = info?.likeness;
		const embedding = vectors ? vectors.text.done < vectors.text.total || vectors.images.done + vectors.images.failed < vectors.images.total : false;
		if (!info || (!info.asked && !embedding)) return;
		timer = setTimeout(async () => {
			const next = await (load ? load() : request());
			if (next && next !== 'updating') info = next;
			watch();
		}, info.asked ? 2000 : 15_000);
	}

	onMount(() => {
		void (load ? load() : request()).then((loaded) => {
			updating = loaded === 'updating';
			info = loaded === 'updating' ? null : loaded;
			checked = true;
			watch();
			if (info?.kept?.failed) void (loadFailures ? loadFailures() : load ? Promise.resolve(null) : requestFailures()).then((counted) => { failures = counted; });
		});
		return () => clearTimeout(timer);
	});

	async function ask(count: number) {
		busy = true;
		failed = '';
		const next = await (read ? read(count) : request(count));
		busy = false;
		if (next === 'updating') failed = 'The copy is still switching to the site’s latest version. Try again in a few minutes.';
		else if (next) info = next;
		else failed = 'That didn’t go through. Try again in a moment.';
		watch();
	}

	const left = $derived(info ? Math.max(info.total - info.read - info.failed, 0) : 0);
	const dollars = (value: number) => (value < 0.01 ? 'under $0.01' : `$${value.toFixed(2)}`);
	const cost = $derived.by(() => {
		const usage = info?.usage;
		if (!usage?.pictures || !(usage.input || usage.output)) return null;
		const each = (usage.input * price.input + usage.output * price.output) / 1_000_000 / usage.pictures;
		return { spent: each * usage.pictures, rest: each * left, tokens: Math.round((usage.input + usage.output) / usage.pictures) };
	});
	const size = (bytes: number) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(Math.round(bytes / 1e6), bytes ? 1 : 0).toLocaleString()} MB`);
	const kept = $derived(info?.kept && (info.kept.kept || info.kept.failed) ? `${info.kept.kept.toLocaleString()} of ${info.total.toLocaleString()} pictures kept, ${size(info.kept.bytes)}${info.kept.failed ? `, ${info.kept.failed.toLocaleString()} that couldn’t be fetched` : ''}.` : '');
	/** The site's own copy where there is one, so a picture still shows after its address has gone. */
	const shown = (picture: PictureReading['recent'][number]) => (picture.kept && !load ? `${ENDPOINT}?picture=${encodeURIComponent(picture.url)}` : picture.url);
	const counts = $derived(info ? `${info.read.toLocaleString()} of ${info.total.toLocaleString()} pictures read, ${info.withWords.toLocaleString()} with words in them${info.described ? `, ${info.described.toLocaleString()} described` : ''}${info.failed ? `, ${info.failed.toLocaleString()} that couldn’t be read` : ''}.` : '');
</script>

<Section title="Words in pictures">
	<p>A vision model reads the text in your saved pictures and says what each shows, so a poster or a screenshot is found by what it says and a photograph by what is in it. Both are kept with the picture and read only once; the same picture at two addresses is read once. New saves are read as they arrive; older ones only when asked here.</p>
	{#if failed}<Notice tone="error">{failed}</Notice>{/if}
	{#if !checked}
		<p class="hint">Checking…</p>
	{:else if updating}
		<Notice>The copy is still switching to the site’s latest version, which takes a few minutes after an update. Reload this page then.</Notice>
	{:else if !info}
		<Notice>The copy needs the site’s Worker, which isn’t running here.</Notice>
	{:else}
		<p class="count" aria-live="polite">{counts}</p>
		{#if kept}<p class="count">{kept}</p>{/if}
		{#if failures}<PictureFailures {failures} />{/if}
		{#if info.error && !info.asked}<Notice tone="error">The last reading stopped because the model didn’t answer: {info.error}</Notice>{/if}
		{#if info.asked > 0}
			<span class="progress">
				<ProgressBar value={info.total ? (info.read + info.failed) / info.total : undefined} label="Reading pictures" />
				<span class="hint">Reading {Math.min(info.asked, left).toLocaleString()} more…</span>
			</span>
		{/if}
		{#if cost}
			<p class="hint">{`So far ${dollars(cost.spent)}: about ${cost.tokens.toLocaleString()} tokens a picture.${left ? ` The ${left.toLocaleString()} left would cost about ${dollars(cost.rest)}.` : ''}`}</p>
		{/if}
		<div class="foot">
			{#if info.asked > 0}
				<Button size="sm" variant="secondary" disabled={busy} onclick={() => ask(0)}>Stop</Button>
			{:else}
				<Button size="sm" variant="secondary" disabled={busy || !left} onclick={() => ask(TRIAL)}>Read {Math.min(TRIAL, left) || TRIAL}</Button>
				<Button size="sm" variant="secondary" disabled={busy || !left} onclick={() => ask(left)}>Read all {left.toLocaleString()}</Button>
			{/if}
		</div>
		{#if info.recent.length}
			<Disclosure>
				{#snippet summary()}The latest {info?.recent.length} read{/snippet}
				<RowList label="Pictures read lately">
					{#each info.recent as picture (picture.url)}
						<Row title={picture.failed ? 'Couldn’t be read' : ''}>
							<span class="reading">
								<a class="picture" href={picture.url} target="_blank" rel="noreferrer"><img src={shown(picture)} alt="" loading="lazy" decoding="async" /></a>
								{#if !picture.failed}
									<span class="said">
										<span class="label">Words in it</span>
										{#if picture.text}<span class="words">{picture.text}</span>{:else}<span>No words found</span>{/if}
										<span class="label">What it shows</span>
										<span>{picture.about || 'No description'}</span>
										{#if (picture.copies ?? 1) > 1}<span class="hint">Saved at {picture.copies} addresses, read once.</span>{/if}
									</span>
								{/if}
							</span>
						</Row>
					{/each}
				</RowList>
			</Disclosure>
		{/if}
	{/if}
</Section>
{#if info?.likeness}<LikenessProgress likeness={info.likeness} />{/if}

<style>
	.count {
		margin: var(--space-2) 0;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2);
		margin: var(--space-2) 0;
	}

	.progress {
		display: grid;
		inline-size: 26rem;
		max-inline-size: 100%;
		gap: var(--space-1);
		margin: var(--space-1) 0;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}

	/* The picture, and beside it (beneath it on a phone) what was read, each part under its own label. */
	.reading {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: var(--space-3);
		margin: var(--space-1) 0;
	}

	.picture {
		display: block;
		flex: none;
	}

	.picture img {
		display: block;
		max-inline-size: 9rem;
		max-block-size: 9rem;
		border-radius: var(--radius-sm);
	}

	.said {
		display: grid;
		flex: 1 1 16rem;
		gap: var(--space-1);
		min-inline-size: 0;
	}

	.label {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.label:not(:first-child) {
		margin-top: var(--space-2);
	}

	/* The words as they stand in the picture: its own line breaks, the page's full ink, set off by a rule. */
	.words {
		padding-inline-start: var(--space-2);
		border-inline-start: 2px solid var(--border-subtle);
		color: var(--text-primary);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
</style>
