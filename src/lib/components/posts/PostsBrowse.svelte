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

	// A small copy the build could not make is taken out, and the squares under it show.
	let missing = $state<string[]>([]);
	const photos = $derived(browse.photos.filter((photo) => !missing.includes(photo.src)));
	function check(image: HTMLImageElement) {
		// One that failed before the page woke up never fires `error`.
		if (image.complete && !image.naturalWidth) missing = [...missing, image.getAttribute('src') ?? ''];
	}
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
				<LinkTile href="/tags/#series" label="Series" icon="🧵" count={browse.series.length} unit="series">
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
				<LinkTile href="/tags/#all-tags" label="Tags" icon={TAGS_CRUMB.icon} count={browse.tagCount} unit="tags">
					<span class="words">{#each browse.tags as tag (tag.name)}<span class="word">#{tag.name}</span>{' '}{/each}</span>
				</LinkTile>
			</li>
		{/if}
		{#if browse.photoCount}
			<li>
				<LinkTile href="/type/photos/" label="Photos" icon={POST_TYPE_EMOJI.photo} count={browse.photoCount} unit="photos">
					<span class="photos">
						<SparkBars shape="cells" values={browse.photoYears.map((year) => year.count)} />
						{#if photos.length}
							<span class="strip">
								{#each photos as photo (photo.src)}<img src={photo.src} alt="" width="96" height="96" decoding="async" use:check onerror={() => (missing = [...missing, photo.src])} />{/each}
							</span>
						{/if}
					</span>
				</LinkTile>
			</li>
		{/if}
		<li>
			<!-- No figure here: "Stats" names no one thing to count, and the page it opens has them all. -->
			<LinkTile href={STATS_CRUMB.href ?? '/posts/stats/'} label={STATS_CRUMB.label} icon={STATS_CRUMB.icon}>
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

	/* The newest photos laid over the squares, which stay under them for a page whose small copies are missing. */
	.photos {
		position: relative;
		display: block;
		height: 100%;
	}

	.strip {
		position: absolute;
		inset: 0;
		display: flex;
		gap: 2px;
		overflow: hidden;
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
	}

	.strip img {
		flex: 1 1 0;
		min-width: 0;
		height: 100%;
		object-fit: cover;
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
