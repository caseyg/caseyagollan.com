<script lang="ts">
	interface Item {
		/** The `id` of the `Fold` it goes to. */
		id: string;
		title: string;
		/** The section's headline figure. */
		figure?: string;
		/** A small heading over the first item that names it. */
		group?: string;
	}

	interface Props {
		/** Names the index for assistive technology. */
		label: string;
		items: Item[];
	}

	let { label, items }: Props = $props();

	let current = $state<string | undefined>();

	// The section in hand is the last whose title has passed the line under the navigation.
	$effect(() => {
		const ids = items.map((item) => item.id);
		let frame = 0;
		const read = () => {
			frame = 0;
			const line = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + window.innerHeight * 0.25;
			let found: string | undefined;
			for (const id of ids) {
				const top = document.getElementById(id)?.getBoundingClientRect().top;
				if (top === undefined) continue;
				if (top > line) break;
				found = id;
			}
			current = found ?? ids[0];
		};
		const queue = () => (frame ||= requestAnimationFrame(read));
		read();
		window.addEventListener('scroll', queue, { passive: true });
		window.addEventListener('resize', queue, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('scroll', queue);
			window.removeEventListener('resize', queue);
		};
	});
</script>

<!--
	The rows of a page of `Fold` sections, as an index beside them on a wide page: each row is a
	section's title and headline figure and goes to it, and the one being read stands out. It stays
	in view while the sections scroll past. A narrow page has no room for it and the sections fold
	to these same rows themselves.
-->
<nav class="fold-index" aria-label={label}>
	<ol>
		{#each items as item (item.id)}
			<li>
				{#if item.group}<span class="group">{item.group}</span>{/if}
				<a href="#{item.id}" aria-current={current === item.id ? 'location' : undefined}>
					<span class="title">{item.title}</span>
					{#if item.figure}<span class="figure">{item.figure}</span>{/if}
				</a>
			</li>
		{/each}
	</ol>
</nav>

<style>
	.fold-index {
		display: none;
	}

	@media (min-width: 64rem) {
		.fold-index {
			position: sticky;
			top: calc(var(--nav-lane) + var(--space-4));
			display: block;
			align-self: start;
			max-height: calc(100dvh - var(--nav-lane) - var(--space-6));
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
		}
	}

	@media print {
		.fold-index {
			display: none;
		}
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.group {
		display: block;
		padding: var(--space-5) 0 var(--space-2);
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: var(--fw-medium);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	li:first-child .group {
		padding-top: 0;
	}

	a {
		display: flex;
		align-items: baseline;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-top: 1px solid var(--border);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		text-decoration: none;
	}

	a:hover,
	a[aria-current] {
		color: var(--text-primary);
	}

	a[aria-current] .title {
		font-weight: var(--fw-medium);
	}

	.title {
		flex: 1 1 auto;
		min-width: 0;
	}

	.figure {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		font-variant-numeric: tabular-nums;
		text-align: end;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
