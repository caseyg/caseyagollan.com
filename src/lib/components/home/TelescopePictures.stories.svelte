<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TelescopePictures from './TelescopePictures.svelte';
	import type { TelescopePicture } from '$lib/telescope';

	const { Story } = defineMeta({ title: 'Site/TelescopePictures', component: TelescopePictures, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const picture = (seed: string, day: number): TelescopePicture => ({ url: `https://picsum.photos/seed/${seed}/480/320`, name: `${seed}.jpg`, added: `2026-12-0${day}T12:00:00.000Z` });
	const all = [picture('skyline', 1), picture('rocks', 2), picture('studio', 3), picture('desk', 4), picture('harbor', 5)];
	const text = `- Based in\n- NYC.\n  - NYC, ![The skyline](${all[0].url}) by the ![Harbor](${all[4].url}) harbor.\n`;

	let kept = $state(all);
	let added = $state('');
	const refuse = async () => { await new Promise((done) => setTimeout(done, 300)); throw new Error('The picture wasn’t deleted. Try again in a moment.'); };
</script>

<!-- Those the text doesn't show come first. Deleting asks; pressing one not in use adds it to the text (its name shows below here). -->
<Story asChild name="In use and not">
	<div style="padding: var(--space-5)">
		<TelescopePictures pictures={kept} source={text} ondelete={(gone) => (kept = kept.filter((picture) => picture.url !== gone.url))} onadd={(picture) => (added = picture.name)} />
		<p>{added}</p>
	</div>
</Story>

<Story asChild name="All in use">
	<div style="padding: var(--space-5)"><TelescopePictures pictures={[all[0], all[4]]} source={text} ondelete={() => {}} /></div>
</Story>

<!-- A delete that didn't work says so in the question. -->
<Story asChild name="Delete refused">
	<div style="padding: var(--space-5)"><TelescopePictures pictures={all} source={text} ondelete={refuse} /></div>
</Story>

<!-- With no pictures there is nothing. -->
<Story asChild name="None">
	<div style="padding: var(--space-5)"><TelescopePictures pictures={[]} source={text} ondelete={() => {}} /></div>
</Story>

<Story asChild name="On a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="padding: var(--space-4)"><TelescopePictures pictures={all} source={text} ondelete={() => {}} /></div>
</Story>
