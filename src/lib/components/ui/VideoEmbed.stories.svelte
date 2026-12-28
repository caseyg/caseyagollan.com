<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Prose from './Prose.svelte';
	import VideoEmbed from './VideoEmbed.svelte';

	const { Story } = defineMeta({ title: 'Primitives/VideoEmbed', component: VideoEmbed });
</script>

<!-- The strip is another film's, stretched to this one's length. -->
<Story name="YouTube with a timeline" asChild>
	<Prose><VideoEmbed video={{ site: 'youtube', id: 'qFvdKk6u3Ao' }} timeline="dfa2dd6bf3c2c7ff" /></Prose>
</Story>

<Story name="Vimeo with a timeline" asChild>
	<Prose><VideoEmbed video={{ site: 'vimeo', id: '3514904' }} timeline="dfa2dd6bf3c2c7ff" /></Prose>
</Story>

<Story name="Without a timeline" asChild>
	<Prose><VideoEmbed video={{ site: 'vimeo', id: '3514904' }} /></Prose>
</Story>
