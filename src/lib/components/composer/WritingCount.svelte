<script lang="ts">
	import Button from '../ui/Button.svelte';
	import { countWords, readingMinutes, writingCount, type WritingCountMode } from '$lib/writing-count.svelte';

	interface Props {
		/** The post's text as written, Markdown included. */
		text: string;
		/** A network's character limit: while one applies the count is characters against it. */
		limit?: number;
		/** Show this instead of the remembered choice (Storybook). */
		mode?: WritingCountMode;
	}

	let { text, limit = 0, mode }: Props = $props();

	const shown = $derived(mode ?? writingCount.mode);
	const words = $derived(countWords(text));
	const minutes = $derived(readingMinutes(words));
	const label = $derived(shown === 'words' ? `${words.toLocaleString()} ${words === 1 ? 'word' : 'words'}` : shown === 'time' ? `${minutes} min read` : '');
	const nextName = $derived(shown === 'words' ? 'Show reading time' : shown === 'time' ? 'Hide the count' : 'Show word count');
</script>

{#if limit}
	<span class="writing-count" class:over={text.length > limit} aria-live="polite">{text.length}/{limit}</span>
{:else if text.trim()}
	<Button variant="quiet" size="sm" class="writing-count" label={nextName} onclick={() => writingCount.next()}>{label}</Button>
{/if}

<style>
	:global(.writing-count) { min-width: 2.5rem; min-height: 1.75rem; color: var(--text-muted); font-size: var(--fs-xs); font-weight: var(--fw-regular); font-variant-numeric: tabular-nums; text-align: right; }
	:global(.button.writing-count) { justify-content: flex-end; padding-inline: var(--space-2); }
	span.writing-count { display: inline-flex; align-items: center; justify-content: flex-end; }
	.over { color: var(--text-primary); text-decoration: underline wavy; font-weight: var(--fw-semibold); }
</style>
