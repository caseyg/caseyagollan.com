<script lang="ts">
	import { Prose } from '$lib/components/ui';
	import { renderContentSync, type MediaSizes } from '$lib/utils/renderContent';
	import { attributionParts } from '$lib/authorship';
	import { localizeLinks } from '$lib/wiki/links';

	interface Props {
		content: string;
		format?: 'text' | 'html' | 'markdown';
		/** The post's `ai-attribution` statement: one that says nobody reviewed it makes its AI runs `ai-autonomous`. */
		stated?: unknown;
		/** The post's pictures' and videos' sizes (`imageSizes`), which keep their room while they load. */
		sizes?: MediaSizes;
	}

	let { content, format = 'markdown', stated, sizes }: Props = $props();
	const unread = $derived(attributionParts(stated)?.review === 'Nr' ? 'ai-autonomous' : undefined);
</script>

<Prose class="e-content post-content">
	{@html localizeLinks(renderContentSync(content, format, unread, sizes))}
</Prose>
