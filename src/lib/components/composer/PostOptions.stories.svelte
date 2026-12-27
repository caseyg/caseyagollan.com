<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostOptions from './PostOptions.svelte';
	import AttributionOptions from '$lib/storybook/AttributionOptions.svelte';
	import FloatingOptions from '$lib/storybook/FloatingOptions.svelte';

	const { Story } = defineMeta({ title: 'Composer/PostOptions', component: PostOptions, tags: ['!autodocs'] });
</script>

<!-- Behind the sliders button on /new: the date is the word Now until another is wanted. -->
<Story asChild name="New post">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} slug="" published="" timeZone="America/New_York" /></div>
</Story>

<!-- The slug the post will get, from its title or first words, until another is typed. -->
<Story asChild name="Suggested slug">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} slug="" suggestedSlug="had-the-best-coffee-at" published="" timeZone="America/New_York" /></div>
</Story>

<Story asChild name="With a slug and a date">
	<div style="max-width: 40rem"><PostOptions format="markdown" source slug="mentions-across-sites" published="2026-12-03T11:26" timeZone="America/New_York" /></div>
</Story>

<!-- In the composers the options float over the page from the sliders button, wherever the page is scrolled to. -->
<Story asChild name="Floating">
	<FloatingOptions />
</Story>

<!-- The post's AI Attribution statement, asked one question at a time: each row appears once the one before it has an answer, and "Entirely human" asks nothing more. Under the options, what the answers write as they change: the YAML line, the toolkit's icons, the hashtag, and the chip on the post. -->
<Story asChild name="AI attribution from the marks">
	<AttributionOptions text={'I wrote this sentence, and this one too. <ai by="Claude Fable 5.2">A model wrote this one.</ai>'} />
</Story>

<Story asChild name="AI attribution half answered">
	<AttributionOptions statement="AIA Ph SeCe v1.0" />
</Story>

<Story asChild name="AI attribution stated">
	<AttributionOptions statement="AIA Ph SeCe Hin R Claude Fable 5.2 v1.0" />
</Story>

<Story asChild name="AI attribution entirely human">
	<AttributionOptions statement="AIA Eh v1.0" />
</Story>

<!-- Plain text and HTML have no source to switch to; a review adds its headline. -->
<Story asChild name="Review in plain text">
	<div style="max-width: 40rem"><PostOptions format="text" source={false} headline="" slug="" published="" /></div>
</Story>

<!-- A like has no words, so no format. -->
<Story asChild name="No format">
	<div style="max-width: 40rem"><PostOptions slug="" published="" /></div>
</Story>

<!-- The post editor: the address and date are set elsewhere. -->
<Story asChild name="Format only">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} /></div>
</Story>

<Story asChild name="On a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="max-width: 20rem"><PostOptions format="markdown" source={false} slug="a-long-slug-that-runs-past-the-edge-of-the-row" published="2026-12-03T11:26" timeZone="America/New_York" /></div>
</Story>

<!-- Whether visitors may scrub the post's versions on its page: on for articles unless turned off, off for other posts unless turned on. -->
<Story asChild name="Version history">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} slug="" published="" timeZone="America/New_York" history /></div>
</Story>
