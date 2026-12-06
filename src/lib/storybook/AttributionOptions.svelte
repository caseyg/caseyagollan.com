<script lang="ts">
	import PostOptions from '$lib/components/composer/PostOptions.svelte';
	import AttributionIcons from '$lib/components/posts/AttributionIcons.svelte';
	import { Chip } from '$lib/components/ui';
	import { AI_ATTRIBUTION_URL, attributionTag, statedAttribution } from '$lib/authorship';
	import AiLabel from '$lib/components/posts/AiLabel.svelte';

	/**
	 * The post options with what the AI attribution rows write, shown as they change: the line
	 * in the post's YAML, the toolkit's icons, the statement as a hashtag, and the chip a
	 * reader sees on the post.
	 */
	let { statement = '', marked = false }: { statement?: string; marked?: boolean } = $props();
	// svelte-ignore state_referenced_locally
	let attribution = $state(statement);
	const said = $derived(statedAttribution(attribution));
</script>

<div class="story">
	<PostOptions format="markdown" source={false} slug="" published="" bind:attribution {marked} />
	<dl>
		<dt>YAML</dt>
		<dd><pre>{attribution ? `ai-attribution: ${attribution}` : ' '}</pre></dd>
		<dt>Label</dt>
		<dd><AiLabel statement={attribution} look="beside" /></dd>
		<dt>Icons</dt>
		<dd><AttributionIcons statement={attribution} /></dd>
		<dt>Tag</dt>
		<dd>{attributionTag(attribution)}</dd>
		<dt>On the post</dt>
		<dd class="post">{#if said}<AiLabel statement={said.short} look="beside" /><Chip href={AI_ATTRIBUTION_URL} title={said.full} target="_blank" rel="noopener"><AttributionIcons statement={said.short} level={false} /> {said.short}</Chip>{/if}</dd>
	</dl>
</div>

<style>
	.post {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	.story {
		display: grid;
		gap: var(--space-5);
		max-width: 40rem;
	}

	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: var(--space-3) var(--space-4);
		align-items: center;
		margin: 0;
		min-height: 9rem;
	}

	dt {
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	dd {
		margin: 0;
		min-height: 1.5rem;
	}

	pre {
		margin: 0;
		font-family: var(--font-mono);
		font-size: var(--fs-sm);
		white-space: pre-wrap;
	}
</style>
