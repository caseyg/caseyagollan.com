<script lang="ts">
	import { Streamdown } from 'svelte-streamdown';

	interface Props {
		/** The Markdown so far; more of it is added at the end as it is written. */
		content: string;
		/** A line inside other words, with no blocks of its own. */
		inline?: boolean;
	}

	let { content, inline = false }: Props = $props();
	// Words are there as soon as they come; each only fades in where it stands.
	const ANIMATION = { enabled: true, animateOnMount: true, type: 'fade', tokenize: 'word', duration: 180, timingFunction: 'ease-out' } as const;
	const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<!--
	Markdown a model is still writing, drawn as it arrives with Streamdown (its Svelte port): marks and links not
	closed yet read as they will. Import it from its own file: it isn't in `ui/index.ts`, so pages that stream nothing don't load Streamdown.
-->
<Streamdown {content} {inline} animation={still ? { enabled: false } : ANIMATION} allowedImagePrefixes={[]} />
