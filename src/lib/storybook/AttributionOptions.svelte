<script lang="ts">
	import PostOptions from '$lib/components/composer/PostOptions.svelte';
	import AttributionIcons from '$lib/components/posts/AttributionIcons.svelte';
	import { Chip } from '$lib/components/ui';
	import { AI_ATTRIBUTION_URL, aiLevel, attributionTag, statedAttribution } from '$lib/authorship';
	import AiLevelIcon from '$lib/components/posts/AiLevelIcon.svelte';

	/**
	 * The post options with what the AI attribution rows write, shown as they change: the line
	 * in the post's YAML, the toolkit's icons, the statement as a hashtag, and the chip a
	 * reader sees on the post.
	 */
	let { statement = '', marked = false }: { statement?: string; marked?: boolean } = $props();
	// svelte-ignore state_referenced_locally
	let attribution = $state(statement);
	const said = $derived(statedAttribution(attribution));
	const level = $derived(aiLevel(attribution));
</script>

<div class="story">
	<PostOptions format="markdown" source={false} slug="" published="" bind:attribution {marked} />
	<dl>
		<dt>YAML</dt>
		<dd><pre>{attribution ? `ai-attribution: ${attribution}` : ' '}</pre></dd>
		<dt>Level</dt>
		<dd>{#if level}<AiLevelIcon {level} label />{/if}</dd>
		<dt>Icons</dt>
		<dd><AttributionIcons statement={attribution} /></dd>
		<dt>Tag</dt>
		<dd>{attributionTag(attribution)}</dd>
		<dt>On the post</dt>
		<dd>{#if said}<Chip href={AI_ATTRIBUTION_URL} title={said.full} target="_blank" rel="noopener"><AttributionIcons statement={said.short} /> {said.short}</Chip>{/if}</dd>
	</dl>
</div>

<style>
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
