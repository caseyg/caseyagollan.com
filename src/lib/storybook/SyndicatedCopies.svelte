<script lang="ts">
	import { Chip, Heading, Prose } from '$lib/components/ui';
	import ThreadComposer from '$lib/components/composer/ThreadComposer.svelte';
	import { characterCount } from '$lib/social-text';
	import { parsePost } from '$lib/server/parse-post';
	import { publicationForPost } from '$lib/server/publishing/publication';
	import { syndicationText } from '$lib/server/publishing/syndication';
	import { serializeJsonFeed } from '$lib/server/feeds';

	/**
	 * A post's copies off the site, made by the code that sends them: the Bluesky text, the
	 * Mastodon text under its content warning, and the feed item as a reader that doesn't know
	 * `<ai>` shows it.
	 */
	let { markdown }: { markdown: string } = $props();
	const made = $derived.by(async () => {
		const post = parsePost(markdown, 'notes', '2026-12-06-authorship.md');
		const publication = await publicationForPost(post);
		const copy = { ...publication, idempotencyKey: 'story' };
		const item = JSON.parse(serializeJsonFeed([post])).items[0] as { content_html: string };
		return {
			warning: publication.warning,
			bluesky: syndicationText(copy, 300, 3000, 'bluesky'),
			mastodon: syndicationText(copy, 500, Infinity, 'mastodon'),
			// A feed reader keeps the words of an element it doesn't know and drops the element.
			feed: item.content_html.replace(/<\/?ai\b[^>]*>/g, '')
		};
	});
</script>

{#await made then copies}
	<div class="copies">
		<section>
			<Heading level={3}>Bluesky</Heading>
			<ThreadComposer posts={[copies.bluesky]} name="bluesky" id="story-bluesky" label="Bluesky post text" limit={300} count={(text) => characterCount(text, 'bluesky')} />
		</section>
		<section>
			<Heading level={3}>Mastodon</Heading>
			{#if copies.warning}<Chip title="Mastodon content warning">CW: {copies.warning}</Chip>{/if}
			<ThreadComposer posts={[copies.mastodon]} name="mastodon" id="story-mastodon" label="Mastodon post text" limit={500} count={(text) => characterCount(text, 'mastodon')} />
		</section>
		<section>
			<Heading level={3}>Feed reader</Heading>
			<Prose>{@html copies.feed}</Prose>
		</section>
	</div>
{/await}

<style>
	.copies {
		display: grid;
		gap: var(--space-6);
		max-width: 40rem;
	}

	section {
		display: grid;
		gap: var(--space-2);
		justify-items: start;
	}

	section > :global(*:not(.chip)) {
		justify-self: stretch;
	}
</style>
