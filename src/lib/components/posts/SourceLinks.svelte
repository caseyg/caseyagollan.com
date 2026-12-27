<script lang="ts">
	import { ArenaMark, Chip } from '$lib/components/ui';
	import { firstPerNetwork, type SocialCardSource } from '$lib/social-card';

	/** A post's links out to its copies elsewhere, each drawn as its network's mark: 🦋, 🐘, or Are.na's logo. */
	let { sources }: { sources: SocialCardSource[] } = $props();
</script>

{#each firstPerNetwork(sources) as source (source.url)}
	{#if source.hidden}<a class={source.className} href={source.url} hidden aria-hidden="true" tabindex="-1">{source.title}</a>
	{:else}<Chip href={source.url} size="sm" class={source.className} title={source.title} aria-label={source.title} target="_blank" rel="noopener">{#if source.logo === 'arena'}<ArenaMark />{:else}{source.label}{/if}</Chip>{/if}
{/each}
