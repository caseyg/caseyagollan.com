<script lang="ts">
	interface Line {
		text: string;
		/** Where pressing the line goes. */
		href?: string;
	}

	interface Props {
		/** Names the list for assistive technology. */
		label: string;
		lines: Line[];
	}

	let { label, lines }: Props = $props();
</script>

<!-- Sentences one under another, each a link to where it was said: questions asked, lines quoted. A long one is cut at three lines. -->
<ul class="line-list" aria-label={label}>
	{#each lines as line, index (index)}
		<li>{#if line.href}<a href={line.href}>{line.text}</a>{:else}<span>{line.text}</span>{/if}</li>
	{/each}
</ul>

<style>
	.line-list {
		display: grid;
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	li > * {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		color: inherit;
		text-decoration: none;
	}

	a:hover,
	a:focus-visible {
		color: var(--text-primary);
		text-decoration: underline;
	}
</style>
