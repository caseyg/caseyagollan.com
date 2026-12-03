<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Row, RowList, SegmentedPill, Switch, TextField } from '$lib/components/ui';
	import { POST_FORMATS } from '$lib/posting-settings';

	interface Props {
		/** `text`, `markdown` or `html`; leave out for a post with no words of its own. Sent as `format`. */
		format?: string;
		/** Whether Markdown is edited as its source. Leave out where there is no rich editor to turn off. */
		source?: boolean;
		/** A review's headline, sent as `name`. Leave out for other posts. */
		headline?: string;
		/** The last part of the post's address, sent as `slug`. Leave out where the address is set elsewhere. */
		slug?: string;
		/** The date the post carries, as a `datetime-local` value; empty is the moment it is published. Sent as `published`. */
		published?: string;
		/** The zone the date is read in, for the time a date starts from. */
		timeZone?: string;
	}

	let { format = $bindable(), source = $bindable(), headline = $bindable(), slug = $bindable(), published = $bindable(), timeZone }: Props = $props();

	const ID = $props.id();

	/** This minute in the site's zone, as a `datetime-local` value. */
	function now(): string {
		const parts = Object.fromEntries(
			new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
				.formatToParts(new Date()).map((part) => [part.type, part.value])
		);
		return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
	}

	// The date stays the word Now until another is wanted.
	async function setDate() {
		published = now();
		await tick();
		const field = document.getElementById(`${ID}-published`) as HTMLInputElement | null;
		field?.focus();
		try { field?.showPicker?.(); } catch { /* The field is there to type in. */ }
	}
</script>

<!-- What sits behind the composer's sliders button: one row for each thing, its control at the end. -->
<div class="post-options">
	<RowList label="Post options" flush>
		{#if format !== undefined}
			<Row title="Format">
				{#snippet action()}
					<SegmentedPill segments={POST_FORMATS.map(({ value, label }) => ({ value, label }))} size="md" tone="quiet" label="Format" bind:value={format} />
					<input type="hidden" name="format" value={format} />
				{/snippet}
			</Row>
			{#if source !== undefined && format === 'markdown'}
				<Row title="Markdown source">{#snippet action()}<Switch bind:checked={source} aria-label="Markdown source" />{/snippet}</Row>
			{/if}
		{/if}
		{#if headline !== undefined}
			<Row title="Headline" fill>{#snippet action()}<TextField bare label="Headline" name="name" bind:value={headline} placeholder="None" autocomplete="off" />{/snippet}</Row>
		{/if}
		{#if slug !== undefined}
			<Row title="Slug" fill>{#snippet action()}<TextField bare label="Slug" name="slug" bind:value={slug} placeholder="From the title" autocomplete="off" autocapitalize="off" spellcheck="false" />{/snippet}</Row>
		{/if}
		{#if published !== undefined}
			<Row title="Published">
				{#snippet action()}
					{#if published}
						<span class="date">
							<TextField bare label="Published" id="{ID}-published" name="published" type="datetime-local" bind:value={published} />
							<Button variant="icon" size="sm" icon="close" label="Publish now" onclick={() => { published = ''; }} />
						</span>
					{:else}
						<Button size="sm" onclick={setDate}>Now</Button>
					{/if}
				{/snippet}
			</Row>
		{/if}
	</RowList>
</div>

<style>
	.post-options {
		padding: 0 var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: var(--fs-sm);
	}

	/* Every row is as tall as the tallest control, whatever it holds. */
	.post-options :global(.row-body) {
		min-height: 2.75rem;
		box-sizing: border-box;
		padding-block: var(--space-2);
	}

	.post-options :global(.row-title) {
		color: var(--text-secondary);
		font-weight: var(--fw-regular);
		white-space: nowrap;
	}

	.date {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		/* The round button's mark, not its edge, lines up with the controls above. */
		margin-inline-end: calc(-1 * var(--space-1));
	}
</style>
