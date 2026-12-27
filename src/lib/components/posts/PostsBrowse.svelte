<script lang="ts">
	import { LinkTile, ProgressDots, SparkBars } from '$lib/components/ui';
	import type { PostsBrowse } from '$lib/posts-browse';
	import { POST_TYPE_EMOJI } from '$lib/posts-types';
	import { STATS_CRUMB, TAGS_CRUMB } from './trail';

	interface Props {
		browse: PostsBrowse;
	}

	let { browse }: Props = $props();

	/** Series named in the tile; the rest are on the page it opens. */
	const SERIES = 3;
</script>

<!--
	The other ways into the posts, over the feed on /posts: series, tags, photos and the stats page,
	each a tile with a glimpse of what is there. Drawn by the server at a set height, so the feed
	under it never moves.
-->
<nav class="posts-browse" aria-label="Browse posts">
	<ul>
		{#if browse.series.length}
			<li>
				<LinkTile href="/tags/" label="Series" icon="🧵" count={browse.series.length} unit="series">
					<span class="lines">
						{#each browse.series.slice(0, SERIES) as one (one.name)}
							<span class="line"><span class="word">{one.name}</span><ProgressDots value={one.published} total={one.total} /></span>
						{/each}
					</span>
				</LinkTile>
			</li>
		{/if}
		{#if browse.tagCount}
			<li>
				<LinkTile href="/tags/#all-tags" label={TAGS_CRUMB.label} icon={TAGS_CRUMB.icon} count={browse.tagCount} unit="tags">
					<span class="words">{#each browse.tags as tag (tag.name)}<span class="word">#{tag.name}</span>{' '}{/each}</span>
				</LinkTile>
			</li>
		{/if}
		{#if browse.photoCount}
			<li>
				<LinkTile href="/type/photos/" label="Photos" icon={POST_TYPE_EMOJI.photo} count={browse.photoCount} unit="photos">
					<SparkBars shape="cells" values={browse.photoYears.map((year) => year.count)} />
				</LinkTile>
			</li>
		{/if}
		<li>
			<LinkTile href={STATS_CRUMB.href ?? '/posts/stats/'} label={STATS_CRUMB.label} icon={STATS_CRUMB.icon} count={browse.posts} unit="posts by Casey">
				<SparkBars values={browse.months} />
			</LinkTile>
		</li>
	</ul>
</nav>

<style>
	.posts-browse {
		margin-block: 0 var(--space-5);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
		gap: var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		min-width: 0;
	}

	.lines {
		display: grid;
		gap: 1px;
	}

	.line {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.lines,
	.words {
		color: var(--text-secondary);
		font-size: var(--fs-xs);
		line-height: 1.45;
	}

	.words {
		display: block;
	}

	.word {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.words .word {
		display: inline-block;
		max-width: 100%;
		margin-inline-end: 0.5em;
		vertical-align: bottom;
	}

	/* Two across where four would be too narrow to read. */
	@media (max-width: 520px) {
		ul {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--space-2);
		}
	}
</style>
