<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import EditableFigure from './EditableFigure.svelte';
	import { Prose } from '$lib/components/ui';

	const { Story } = defineMeta({ title: 'Composer/EditableFigure', component: EditableFigure, tags: ['!autodocs'] });
</script>

<script lang="ts">
	import type { Figure } from '$lib/markdown-figure';

	const image = '/author-avatar.webp';
	let right = $state<Figure>({ src: image, alt: "Casey's avatar", caption: 'A right-aligned figure sits beside the text and stacks on phones.', align: 'right' });
	let selected = $state<Figure>({ src: image, alt: "Casey's avatar", caption: 'The <a href="/library/">recently acquired shelves</a>.', align: 'narrow' });
	let full = $state<Figure>({ src: image, alt: '', caption: '', align: 'full' });
	let markdownImage = $state<Figure>({ src: image, alt: "Casey's avatar", caption: '', align: 'full' });
	let photo = $state<Figure>({ src: image, alt: '', caption: '', align: 'full' });
	const update = (figure: Figure, changes: Partial<Figure>) => Object.assign(figure, changes);
	let main = $state(true);
	let clip = $state<Figure>({ src: '/story-clip.mp4', alt: 'A test pattern', caption: '', align: 'full' });
	let written = $state<Figure>({ src: image, alt: "Casey's avatar", caption: '[The sculpture](https://example.com/) in *2019*', align: 'full' });
</script>

{#snippet text()}
	<p>Figures float beside the paragraphs that follow them, the way they do on the post. Click the image to select it and change its placement or alt text, and click the caption to edit it in place.</p>
	<p>Captions keep their links, emphasis and code, and stay one line of HTML in the Markdown source.</p>
{/snippet}

<Story asChild name="Beside the text">
	<Prose><EditableFigure figure={right} onchange={changes => update(right, changes)} />{@render text()}</Prose>
</Story>

<Story asChild name="Selected">
	<Prose><p>&nbsp;</p><EditableFigure figure={selected} selected oncrop={() => {}} onchange={changes => update(selected, changes)} />{@render text()}</Prose>
</Story>

<Story asChild name="Full width without a caption">
	<Prose><p>&nbsp;</p><EditableFigure figure={full} selected onchange={changes => update(full, changes)} />{@render text()}</Prose>
</Story>

<Story asChild name="Markdown image, selected">
	<Prose><p>&nbsp;</p><EditableFigure variant="image" figure={markdownImage} selected onchange={changes => update(markdownImage, changes)} /><p>A Markdown image on its own line has the same controls. Placing it beside the text or captioning it makes it a figure.</p></Prose>
</Story>

<Story asChild name="Main image">
	<Prose><p>&nbsp;</p><EditableFigure variant="image" figure={markdownImage} selected {main} onmain={on => (main = on)} onchange={changes => update(markdownImage, changes)} /><p>Right-click the picture, or hold a finger on it, to make it the post's main image or to stop it being one.</p></Prose>
</Story>

<Story asChild name="Attached photo">
	<Prose><EditableFigure variant="photo" figure={photo} onchange={changes => update(photo, changes)} /><p>An attached photo shows its alt text beneath it, as the post does. Click beneath the photo to write it.</p></Prose>
</Story>

<!-- A picture dropped into the text, still on its way to the site: nothing to edit yet. -->
<Story asChild name="Uploading">
	<Prose><EditableFigure figure={markdownImage} variant="image" uploading /></Prose>
</Story>

<!-- A caption written in Markdown: leaving it turns the link and the emphasis into what they stand for. -->
<Story asChild name="Caption in Markdown">
	<Prose><EditableFigure figure={written} selected onchange={changes => update(written, changes)} /></Prose>
</Story>

<Story asChild name="Video, selected">
	<Prose><p>&nbsp;</p><EditableFigure ontrim={() => {}} figure={clip} variant="image" selected onchange={changes => update(clip, changes)} /><p>A video in the text plays in place with its own controls, as it does on the post.</p></Prose>
</Story>

<Story asChild name="Video, uploading">
	<Prose><EditableFigure figure={{ ...clip, video: true }} variant="image" uploading /></Prose>
</Story>
