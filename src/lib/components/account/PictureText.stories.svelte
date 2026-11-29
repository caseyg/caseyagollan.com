<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { PictureFailures, PictureReading } from '$lib/source-status';
	import PictureText from './PictureText.svelte';

	const later = <T,>(value: T) => () => new Promise<T>((resolve) => setTimeout(() => resolve(value), 300));
	const cover = (isbn: string) => `/library/img/${isbn}.jpg`;
	const none: PictureReading = { total: 6912, read: 0, withWords: 0, failed: 0, asked: 0, usage: { pictures: 0, input: 0, output: 0 }, recent: [] };
	const tried: PictureReading = {
		total: 6912, read: 19, withWords: 11, described: 19, failed: 1, asked: 0, usage: { pictures: 19, input: 24_700, output: 2_300 },
		recent: [
			{ url: cover('0822359383'), text: 'TWO CHEERS FOR ANARCHISM\nSix Easy Pieces on Autonomy, Dignity, and Meaningful Work and Play\nJames C. Scott', about: 'A book cover with red hand-lettered type on white and a circled A.', copies: 2, at: '2026-11-28T18:30:00Z', failed: false },
			{ url: cover('0262033658'), text: '', about: 'A photograph of people around a table playing a board game.', at: '2026-11-28T18:30:00Z', failed: false },
			{ url: cover('0000000000'), text: '', at: '2026-11-28T18:30:00Z', failed: true }
		]
	};
	const done: PictureReading = { ...tried, likeness: { text: { total: 61_240, done: 18_420, counted: 2_880, tokens: 3_960_000 }, images: { total: 54_662, done: 7_130, failed: 412, counted: 96, tokens: 24_900, shrunk: 7 } }, kept: { kept: 6871, bytes: 842_000_000, failed: 41 }, read: 6890, withWords: 3120, described: 6890, failed: 22, usage: { pictures: 6890, input: 8_950_000, output: 830_000 } };

	const failures: PictureFailures = { total: 41, sought: 41, back: 6, moved: 12, why: [['Answered 404', 22], ['Answered 403', 11], ['Public DNS lookup failed', 8]], sources: [['raindrop', 33], ['readwise', 8]], years: [['2024', 9], ['2017', 32]], hosts: [['pbs.twimg.com', 14, 'Answered 404'], ['static01.nyt.com', 9, 'Answered 403']] };

	/** A pass that gets ten pictures further each time it is asked, as the real one does. */
	const live = () => {
		let read = 19, asked = 0;
		const now = (): PictureReading => ({ ...tried, read, withWords: Math.round(read * 0.45), asked, usage: { pictures: read, input: read * 1300, output: read * 120 } });
		return {
			load: async () => { if (asked > 0) { read += 10; asked = Math.max(asked - 10, 0); } return now(); },
			read: async (count: number) => { asked = count; return now(); }
		};
	};
	const running = live();

	const { Story } = defineMeta({ title: 'Site/PictureText', component: PictureText, parameters: { docs: { story: { height: '420px' } } } });
</script>

<!-- On /account under Saves, beneath Saved copies: nothing read yet, a trial of 20 offered first. -->
<Story name="Nothing read yet" args={{ load: later(none), read: later(none) }} />

<!-- After the trial: what it cost, what the rest would, and the words to judge the reading by. -->
<Story name="After a trial" args={{ load: later(tried), read: later(tried) }} />

<!-- Press Read all: the bar fills as the pictures are read, ten at a time. -->
<Story name="Reading" args={{ load: running.load, read: running.read }} />

<!-- With the site's own copies: how many pictures are kept, and how much room they take. -->
<Story name="All read" args={{ load: later(done), read: later(done), loadFailures: later(failures) }} />

<!-- The model isn't answering: the pass stops itself on the first picture and says why. -->
<Story name="Model not answering" args={{ load: later({ ...none, error: 'InferenceUpstreamError: 3040: Capacity temporarily exceeded' }), read: later(none) }} />

<!-- The few minutes after a deploy, while the copy still runs the version before. -->
<Story name="Still updating" args={{ load: later('updating' as const) }} />

<!-- The dev server, where there is no Worker to hold the copy. -->
<Story name="Not available" args={{ load: later(null) }} />
