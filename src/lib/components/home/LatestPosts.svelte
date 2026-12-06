<script lang="ts">
	import type { LatestLine } from '$lib/home-options';

	interface Props {
		posts: LatestLine[];
		/** `lines`: a day and a title or first words, one to a row. `cards`: boxes side by side. `lead`: one post, large. */
		variant?: 'lines' | 'cards' | 'lead';
		/** Lines: show a note's first words in full rather than on one line. */
		wrap?: boolean;
	}

	let { posts, variant = 'lines', wrap = false }: Props = $props();
</script>

{#if variant === 'lead'}
	{#each posts.slice(0, 1) as post (post.href)}
		<a class="lead" href={post.href}>
			{#if post.picture}<img src={post.picture.url} alt={post.picture.alt ?? ''} loading="lazy" />{/if}
			<span class="day">{post.day}</span>
			<span class="lead-title">{post.title ?? post.text}</span>
			{#if post.title}<span class="lead-text">{post.text}</span>{/if}
		</a>
	{/each}
{:else if variant === 'cards'}
	<ul class="cards">
		{#each posts as post (post.href)}
			<li>
				<a class="card" href={post.href}>
					<span class="day">{post.day}</span>
					{#if post.title}<span class="card-title">{post.title}</span>{/if}
					<span class="card-text" class:alone={!post.title}>{post.text}</span>
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<ul class="lines" class:wrap>
		{#each posts as post (post.href)}
			<li>
				<a class="line" href={post.href}>
					<span class="day">{post.day}</span>
					<span class="words" class:titled={!!post.title}>{post.title ?? post.text}</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul,
	.lead {
		font-size: var(--fs-base);
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	a {
		color: inherit;
		text-decoration: none;
	}

	.day {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		letter-spacing: var(--tracking-wide);
		text-transform: uppercase;
		white-space: nowrap;
	}

	/* Lines */
	.lines li + li {
		border-top: 1px solid var(--border-subtle);
	}

	.line {
		display: grid;
		grid-template-columns: 4.5rem minmax(0, 1fr);
		align-items: baseline;
		gap: var(--space-3);
		padding: var(--space-3) 0;
	}

	.words {
		overflow: hidden;
		color: var(--text-secondary);
		font-weight: var(--fw-light);
		line-height: var(--lh-snug);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.wrap .words {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		white-space: normal;
	}

	.words.titled {
		color: var(--text-primary);
		font-weight: var(--fw-medium);
	}

	/* Cards */
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
		gap: var(--space-4);
	}

	.cards li {
		display: flex;
	}

	.card {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: var(--space-2);
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		transition: background-color var(--duration) var(--ease);
	}

	.card-title {
		font-size: var(--fs-lg);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-tight);
		letter-spacing: var(--tracking-tight);
		text-wrap: balance;
	}

	.card-text {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		color: var(--text-secondary);
		font-weight: var(--fw-light);
		line-height: var(--lh-normal);
	}

	.card-text.alone {
		-webkit-line-clamp: 5;
		line-clamp: 5;
		color: var(--text-primary);
		font-size: var(--fs-md);
	}

	/* Lead */
	.lead {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
	}

	.lead img {
		width: 100%;
		max-height: 24rem;
		border-radius: var(--radius-lg);
		object-fit: cover;
	}

	.lead-title {
		font-size: clamp(var(--fs-2xl), 4vw, 3.25rem);
		font-weight: var(--fw-semibold);
		line-height: 1.08;
		letter-spacing: var(--tracking-tight);
		text-wrap: balance;
	}

	.lead-text {
		max-width: var(--measure);
		color: var(--text-secondary);
		font-size: var(--fs-md);
		font-weight: var(--fw-light);
		line-height: var(--lh-relaxed);
	}

	@media (hover: hover) {
		.card:hover {
			background-color: var(--surface-1);
		}

		.line:hover .words,
		.lead:hover .lead-title {
			text-decoration: underline;
			text-underline-offset: var(--underline-offset);
		}
	}

	a:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 2px;
		border-radius: var(--radius-sm);
	}
</style>
