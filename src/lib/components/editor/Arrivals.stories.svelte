<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import MarkdownEditor from '$lib/components/MarkdownEditor.svelte';

	const { Story } = defineMeta({ title: 'Composer/Arrivals', component: MarkdownEditor, tags: ['!autodocs'] });
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Button } from '$lib/components/ui';
	import type { ImageSize } from '$lib/image-size';
	import type { AwaitedPicture } from '$lib/video-post';
	import type { Awaiting } from './awaited-pictures';

	const VIDEO = 'https://caseyagollan.com/story-clip.mp4';
	const SAID = [
		'So this is the page as it was before, and you can see everything on it is a list. That was fine when there were ten of them, but by now there are a few hundred and nobody scrolls that far.',
		'What I wanted instead was to see the whole year at once. Each of these little marks is one post, and the taller ones are the ones with pictures in them.',
		'And then when you press on one it opens in place, so you never lose where you were. That is really the whole idea, and I think it could work for the other pages too.'
	];
	const SHAPES = { wide: { width: 1600, height: 900 }, tall: { width: 900, height: 1600 } };
	const drawing = (hue: number, { width, height }: ImageSize) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="hsl(${hue} 30% 80%)"/><circle cx="${width / 2}" cy="${height / 2}" r="260" fill="hsl(${hue} 40% 60%)"/></svg>`)}`;
	const at = (index: number) => 10 + index * 20;
	const figure = (index: number, shape: ImageSize) => `<figure><img src="${drawing(index * 90, shape)}" alt="A drawing" width="${shape.width}" height="${shape.height}"><figcaption>${['The page as a list', '', 'One post opened in place'][index]} <a href="${VIDEO}#t=${at(index)}">0:${at(index)}</a></figcaption></figure>`;

	let editor = $state<MarkdownEditor>();
	let value = $state('');
	let awaiting = $state.raw<Awaiting>();
	let timers: ReturnType<typeof setTimeout>[] = [];
	const stop = () => { timers.forEach(clearTimeout); timers = []; };
	onDestroy(stop);

	/** What the job would send, a few seconds apart: words, more words, then each picture, the second of which is left out. */
	function play(shape: ImageSize, beside = false) {
		stop();
		const said = (count: number, pictures: number[] = []) => SAID.slice(0, count).flatMap((words, index) => {
			const shown = pictures.includes(index) ? [figure(index, shape)] : [];
			if (!beside) return [words, ...shown];
			// The second paragraph joins the first once its picture is left out.
			const joined = index === 0 && pictures.length > 1;
			return [...shown.map(one => one.replace('<figure>', `<figure class="align-right${shape.height > shape.width ? ' narrow' : ''}">`)), words, ...(joined ? [] : ['---'])];
		}).join('\n\n');
		const list = (states: AwaitedPicture['state'][]) => states.map((state, index) => ({ at: at(index), after: SAID[index].slice(0, 80), state }));
		const tell = (writing: boolean, states: AwaitedPicture['state'][]) => { awaiting = { video: VIDEO, shape, beside, writing, list: list(states) }; };
		const show = (text: string) => editor?.replace(text);
		awaiting = undefined;
		show('');
		const steps = [
			() => tell(true, []),
			() => show(said(1)),
			() => show(said(3)),
			() => tell(false, ['waiting', 'waiting', 'waiting']),
			() => show(said(3, [0])),
			() => tell(false, ['added', 'none', 'waiting']),
			() => { show(said(3, [0, 2])); awaiting = undefined; }
		];
		timers = steps.map((step, index) => setTimeout(step, [100, 300, 3500, 8000, 8500, 10000, 11500][index]));
	}
</script>

<!--
	A video's words and pictures coming into the text: paragraphs write themselves out, each with
	its picture's room under it. What is already there never jumps, and a picture left out gives its room back.
-->
<Story asChild name="From a video">
	<div style="max-width: 40rem">
		<p><Button onclick={() => play(SHAPES.wide)}>Play</Button></p>
		<MarkdownEditor bind:this={editor} bind:value label="Content" bare {awaiting} />
	</div>
</Story>

<!-- The same with each picture beside its paragraph and a divider after the pair, from a video taller than wide. -->
<Story asChild name="Side by side">
	<div style="max-width: 40rem">
		<p><Button onclick={() => play(SHAPES.tall, true)}>Play</Button></p>
		<MarkdownEditor bind:this={editor} bind:value label="Content" bare {awaiting} />
	</div>
</Story>
