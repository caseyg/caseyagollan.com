<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostOptions from './PostOptions.svelte';

	const { Story } = defineMeta({ title: 'Composer/PostOptions', component: PostOptions, tags: ['!autodocs'] });
</script>

<!-- Behind the sliders button on /new: the date is the word Now until another is wanted. -->
<Story asChild name="New post">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} slug="" published="" timeZone="America/New_York" /></div>
</Story>

<Story asChild name="With a slug and a date">
	<div style="max-width: 40rem"><PostOptions format="markdown" source slug="mentions-across-sites" published="2026-12-03T11:26" timeZone="America/New_York" /></div>
</Story>

<!-- The post's AI Attribution statement: left to its marks until how much is an AI's is picked, which opens the rest. -->
<Story asChild name="AI attribution from the marks">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} slug="" published="" attribution="" marked /></div>
</Story>

<Story asChild name="AI attribution stated">
	<div style="max-width: 40rem"><PostOptions format="markdown" source={false} slug="" published="" attribution="AIA Ph Se Ce Hin R Claude Fable 5.2 v1.0" /></div>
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
