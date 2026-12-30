<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Waveform from './Waveform.svelte';

	const { Story } = defineMeta({ title: 'Primitives/Waveform', component: Waveform, tags: ['!autodocs'] });
</script>

<script lang="ts">
	import { RATE, betweenWords, type Trim } from '$lib/video-trim';

	const LENGTH = 24;
	const WORDS = [[2.1, 4.6], [5.2, 9.4], [10.6, 13.1], [13.6, 17.8], [18.6, 21.3]];
	const said = (time: number) => WORDS.some(([start, end]) => time > start && time < end);
	// The same made-up voice every time: syllables in the words, a little hiss between them.
	const peaks = Float32Array.from({ length: LENGTH * RATE }, (_, at) => said(at / RATE) ? 0.15 + 0.6 * Math.abs(Math.sin(at / 11) * Math.sin(at / 47 + 1)) : 0.002 + 0.002 * Math.abs(Math.sin(at)));
	const pauses = [0, ...WORDS.map(([, end]) => end)].map((start, index) => ({ start, end: WORDS[index]?.[0] ?? LENGTH }));
	let trim = $state<Trim>({ start: 1.9, end: 21.6 });
	let active = $state<'start' | 'end'>('start');
	let time = $state(1.9);
	const move = (end: 'start' | 'end', to: number, way?: 1 | -1) => { active = end; trim[end] = time = betweenWords(Math.min(LENGTH, Math.max(0, to)), pauses, way); };
</script>

<!-- Drag a cut or move it with the arrow keys: it goes only where nobody is talking, which is shaded. -->
<Story asChild name="Cuts">
	<div style="max-width: 40rem"><Waveform {peaks} {pauses} to={LENGTH} {trim} {active} {time} onmove={move} onseek={(to) => (time = to)} /></div>
</Story>

<!-- Six seconds around one cut, moved by pressing or dragging anywhere. -->
<Story asChild name="Close">
	<div style="max-width: 40rem"><Waveform close {peaks} {pauses} from={-1.1} to={4.9} {trim} active="start" {time} onmove={move} /></div>
</Story>
