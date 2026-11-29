<script lang="ts">
	import { onMount } from 'svelte';
	import { Notice, Section, SegmentedPill } from '$lib/components/ui';
	import { DEFAULT_POSTING_SETTINGS, POST_FORMATS, parsePostingSettings, type PostFormat, type PostingSettings } from '$lib/posting-settings';

	interface Props {
		/** The owner's CSRF token, sent with the change. */
		csrf?: string;
		/** Stand-ins for the requests, for stories. */
		load?: () => Promise<PostingSettings>;
		save?: (settings: PostingSettings) => Promise<PostingSettings>;
	}

	let { csrf, load, save }: Props = $props();

	const ENDPOINT = '/api/posting/settings';
	let format = $state<PostFormat>(DEFAULT_POSTING_SETTINGS.format);
	let error = $state('');

	async function request(settings?: PostingSettings): Promise<PostingSettings> {
		const response = await fetch(ENDPOINT, {
			method: settings ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
			...(settings ? { headers: { 'content-type': 'application/json', 'x-csrf-token': csrf ?? '' }, body: JSON.stringify(settings) } : {})
		});
		const body = (await response.json().catch(() => ({}))) as { error?: string };
		if (!response.ok) throw new Error(body.error ?? 'The change wasn’t saved.');
		return parsePostingSettings(body);
	}

	onMount(async () => {
		try { format = (await (load ? load() : request())).format; } catch { /* The default stands until it can be read. */ }
	});

	async function choose(next: string) {
		const before = format;
		format = next as PostFormat;
		error = '';
		try { format = (await (save ? save({ format }) : request({ format }))).format; }
		catch (cause) { format = before; error = cause instanceof Error ? cause.message : 'The change wasn’t saved.'; }
	}
</script>

<!-- The format every new post starts in on /new, whatever its type. -->
<Section title="Post format">
	<SegmentedPill segments={POST_FORMATS.map(({ value, label }) => ({ value, label }))} size="md" tone="quiet" label="New posts are written in" value={format} onValueChange={choose} />
	{#if error}<Notice tone="error">{error}</Notice>{/if}
</Section>
