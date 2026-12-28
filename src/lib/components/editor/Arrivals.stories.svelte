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
	import type { Streaming } from './StreamedWords.svelte';

	const VIDEO = 'https://caseyagollan.com/story-clip.mp4';
	const SAID = [
		'So this is the page as it was before, and you can see everything on it is a list. That was fine when there were ten of them, but by now there are a few hundred and nobody scrolls that far.',
		'What I wanted instead was to see the whole year at once. Each of these little marks is one post, and the taller ones are the ones with pictures in them.',
		'And then when you press on one it opens in place, so you never lose where you were. That is really the whole idea, and I think it could work for the other pages too.'
	];
	const SHAPES = { wide: { width: 1600, height: 900 }, tall: { width: 900, height: 1600 } };
	const drawing = (hue: number, { width, height }: ImageSize) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="hsl(${hue} 30% 80%)"/><circle cx="${width / 2}" cy="${height / 2}" r="260" fill="hsl(${hue} 40% 60%)"/></svg>`)}`;
	const at = (index: number) => 10 + index * 20;
	const CAPTIONS = ['The page as a list', '', 'One post opened in place'];
	const figure = (index: number, shape: ImageSize) => `<figure><img src="${drawing(index * 90, shape)}" alt="A drawing" width="${shape.width}" height="${shape.height}"><figcaption><ai by="DeepSeek V4.1 Flash">${CAPTIONS[index]}</ai> <a href="${VIDEO}#t=${at(index)}">0:${at(index)}</a></figcaption></figure>`;

	let editor = $state<MarkdownEditor>();
	let value = $state('');
	let awaiting = $state.raw<Awaiting>();
	let streaming = $state.raw<Streaming>();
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
		/** A caption in pieces, as a model sends them. */
		const write = (index: number) => [...CAPTIONS[index].matchAll(/\S+\s*/g)].forEach((piece, turn) => timers.push(setTimeout(() => {
			streaming = { caption: { at: at(index), text: CAPTIONS[index].slice(0, piece.index + piece[0].length), by: 'DeepSeek V4.1 Flash' } };
		}, turn * 90)));
		awaiting = streaming = undefined;
		show('');
		const steps = [
			() => tell(true, []),
			() => { show(said(2)); streaming = { heard: SAID[2].slice(0, 75) }; },
			() => { show(said(3)); streaming = undefined; },
			() => tell(false, ['waiting', 'waiting', 'waiting']),
			() => write(0),
			() => { show(said(3, [0])); streaming = undefined; },
			() => tell(false, ['added', 'none', 'waiting']),
			() => write(2),
			() => { show(said(3, [0, 2])); awaiting = streaming = undefined; }
		];
		timers = steps.map((step, index) => setTimeout(step, [100, 300, 2500, 3500, 4000, 5500, 6500, 7000, 8500][index]));
	}
</script>

<!--
	A video's words and pictures coming into the text: what was heard is there at once, the paragraph still
	being said too, each with its picture's room under it, where the caption shows as the model writes it. What is already there never jumps, and a picture left out gives its room back.
-->
<Story asChild name="From a video">
	<div style="max-width: 40rem">
		<p><Button onclick={() => play(SHAPES.wide)}>Play</Button></p>
		<MarkdownEditor bind:this={editor} bind:value label="Content" bare {awaiting} {streaming} />
	</div>
</Story>

<!-- The same with each picture beside its paragraph and a divider after the pair, from a video taller than wide. -->
<Story asChild name="Side by side">
	<div style="max-width: 40rem">
		<p><Button onclick={() => play(SHAPES.tall, true)}>Play</Button></p>
		<MarkdownEditor bind:this={editor} bind:value label="Content" bare {awaiting} {streaming} />
	</div>
</Story>
