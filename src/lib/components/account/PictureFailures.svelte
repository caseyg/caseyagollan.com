<script lang="ts">
	import { Count, Disclosure, Heading, Row, RowList } from '$lib/components/ui';
	import type { PictureFailures } from '$lib/source-status';

	interface Props {
		/** The pictures that couldn't be fetched, counted each way. */
		failures: PictureFailures;
		open?: boolean;
	}

	let { failures, open = $bindable(false) }: Props = $props();

	const SOURCES: Record<string, string> = { arena: 'Are.na', raindrop: 'Raindrop', readwise: 'Readwise' };
	const lists = $derived([
		{ name: 'Why', rows: failures.why.map(([title, count]) => ({ title, count, detail: '' })) },
		{ name: 'Saved with', rows: failures.sources.map(([source, count]) => ({ title: SOURCES[source] ?? source, count, detail: '' })) },
		{ name: 'Saved in', rows: failures.years.map(([title, count]) => ({ title, count, detail: '' })) },
		{ name: 'Hosts', rows: failures.hosts.map(([title, count, detail]) => ({ title, count, detail })) }
	].filter((list) => list.rows.length));
	const found = $derived([
		failures.sought ? `${failures.sought.toLocaleString()} looked for again` : '',
		failures.back ? `${failures.back.toLocaleString()} answered the second time` : '',
		failures.moved ? `${failures.moved.toLocaleString()} found on their pages` : ''
	].filter(Boolean).join(', '));
</script>

<!-- On /account beneath the pictures kept: which pictures couldn't be fetched, counted by why, source, year and host. -->
{#if failures.total || failures.back || failures.moved}
	<Disclosure bind:open>
		{#snippet summary()}{failures.total.toLocaleString()} that couldn’t be fetched{/snippet}
		{#if found}<p class="found">{found}.</p>{/if}
		<div class="lists">
			{#each lists as list (list.name)}
				<section>
					<Heading level={4} size="label">{list.name}</Heading>
					<RowList label={list.name}>
						{#each list.rows as row (row.title)}
							<Row title={row.title} detail={row.detail || undefined}>
								{#snippet action()}<Count value={row.count.toLocaleString()} />{/snippet}
							</Row>
						{/each}
					</RowList>
				</section>
			{/each}
		</div>
	</Disclosure>
{/if}

<style>
	.found {
		margin: var(--space-2) 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}

	/* Side by side where there is room; one under another on a phone. */
	.lists {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
		gap: var(--space-2) var(--space-6);
		margin-top: var(--space-3);
	}

	.lists :global(.row-title) {
		overflow-wrap: anywhere;
	}
</style>
