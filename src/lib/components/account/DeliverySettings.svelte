<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Checkbox, ConfirmDialog, Heading, MoreMenu, Notice, Row, RowList, Section, Switch } from '$lib/components/ui';
	import { backlogLine, deliveryDetail, type DeliveryState } from '$lib/delivery-queue';
	import type { SyndicationTemplates as Templates } from '$lib/syndication-template';
	import SyndicationTemplates from './SyndicationTemplates.svelte';

	type Change = { action: 'on'; skip: boolean } | { action: 'off' | 'clear' } | { action: 'retry' | 'remove'; id: string } | { action: 'templates'; templates: Templates };
	type Answer = DeliveryState | { error: string } | null;

	interface Props {
		/** The owner's CSRF token, sent with every change. */
		csrf?: string;
		/** Stand-ins for the requests, for stories. */
		load?: () => Promise<Answer>;
		change?: (change: Change) => Promise<Answer>;
	}

	let { csrf, load, change }: Props = $props();

	const ENDPOINT = '/api/publishing/delivery';
	let info = $state<DeliveryState | null>(null);
	let checked = $state(false);
	let busy = $state(false);
	let failed = $state('');
	let asking = $state(false);
	let skip = $state(true);
	let refused = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function request(body?: Change): Promise<Answer> {
		const response = await fetch(ENDPOINT, {
			method: body ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
			...(body ? { headers: { 'x-csrf-token': csrf ?? '', 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
		}).catch(() => null);
		const answer = ((await response?.json().catch(() => null)) ?? null) as DeliveryState | { error?: string } | null;
		if (response?.ok && answer && 'queue' in answer) return answer;
		// Where publishing is off (previews), there is nothing to show.
		if (!body && response?.status === 503) return null;
		return { error: (answer && 'error' in answer && answer.error) || 'That didn’t go through. Try again in a moment.' };
	}

	/** While posts are going out, look again now and then so the list follows them. */
	function watch() {
		clearTimeout(timer);
		if (!info?.on || !info.queue.some((item) => item.status !== 'failed')) return;
		timer = setTimeout(async () => {
			const next = await (load ? load() : request());
			if (next && 'queue' in next) info = next;
			watch();
		}, 20_000);
	}

	onMount(() => {
		void (load ? load() : request()).then((loaded) => {
			if (loaded && 'queue' in loaded) info = loaded;
			else if (loaded) failed = loaded.error;
			checked = true;
			watch();
		});
		return () => clearTimeout(timer);
	});

	async function send(body: Change): Promise<string> {
		busy = true;
		failed = '';
		const next = await (change ? change(body) : request(body));
		busy = false;
		if (next && 'queue' in next) { info = next; watch(); return ''; }
		return next?.error ?? 'That didn’t go through. Try again in a moment.';
	}
	const act = async (body: Change) => { failed = await send(body); };

	/** Turning on asks first when posts changed while it was off; turning off never asks. */
	function toggle(on: boolean) {
		if (!info || busy) return;
		if (!on) return void act({ action: 'off' });
		// A backlog that couldn't be counted is asked about too, never assumed empty.
		if (info.backlog && !info.backlog.posts) return void act({ action: 'on', skip: false });
		skip = true;
		refused = '';
		asking = true;
	}
	async function agree() {
		refused = await send({ action: 'on', skip });
		if (!refused) asking = false;
	}
</script>

{#if checked && (info || failed)}
	<Section title="Sending">
		{#if failed}<Notice tone="error">{failed}</Notice>{/if}
		{#if info}
			<Switch bind:checked={() => info!.on, toggle} disabled={busy}>Send Webmentions and social copies when a post is published</Switch>
			{#if info.queue.length}
				<div class="queue-head">
					<Heading level={3} size="subtitle">Queue</Heading>
					{#if info.queue.length > 1}<Button size="sm" disabled={busy} onclick={() => act({ action: 'clear' })}>Clear queue</Button>{/if}
				</div>
				<RowList label="Queue">
					{#each info.queue as item (item.id)}
						<Row title={item.title} detail={deliveryDetail(item)}>
							{#snippet action()}
								<MoreMenu
									label="Actions for {item.title}"
									size="sm"
									align="end"
									items={[{ value: 'retry', label: 'Try now', disabled: item.status === 'sending' }, { value: 'open', label: 'Open post' }, { value: 'remove', label: 'Remove', destructive: true, disabled: item.status === 'sending' }]}
									onAction={(value) => (value === 'open' ? window.open(item.url, '_blank', 'noopener') : act({ action: value as 'retry' | 'remove', id: item.id }))}
								/>
							{/snippet}
						</Row>
					{/each}
				</RowList>
			{/if}
			<SyndicationTemplates templates={info.templates} {busy} onsave={(templates) => send({ action: 'templates', templates })} />
			{#if !info.on}
				<ConfirmDialog bind:open={asking} title="Turn on sending?" confirm="Turn on" onconfirm={agree} error={refused}>
					{info.backlog ? backlogLine(info.backlog) : 'Posts changed while sending was off couldn’t be counted.'}
					<span class="skip"><Checkbox bind:checked={skip}>Skip these</Checkbox></span>
				</ConfirmDialog>
			{/if}
		{/if}
	</Section>
{/if}

<style>
	.queue-head { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-top: var(--space-5); }
	.skip { display: block; margin-top: var(--space-3); }
</style>
