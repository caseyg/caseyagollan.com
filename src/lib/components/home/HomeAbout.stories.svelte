<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import HomeAbout from './HomeAbout.svelte';
	import HCardFields from './HCardFields.svelte';
	import { cleanAbout, DEFAULT_HOME_ABOUT, type HomeAbout as About } from '$lib/home-about';
	import { renderContent } from '$lib/utils/renderContent';

	const { Story } = defineMeta({ title: 'Site/HomeAbout', component: HomeAbout, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const draw = (about: About) => ({ currently: renderContent(about.currently), exploring: renderContent(about.exploring) });

	let about = $state(DEFAULT_HOME_ABOUT);
	async function save(patch: Partial<About>) {
		await new Promise((done) => setTimeout(done, 300));
		const next = cleanAbout({ ...about, ...patch });
		if (!next) throw new Error('Each section and the bio need some words, and every link a name and a web address.');
		about = next;
	}
	const refuse = async () => { await new Promise((done) => setTimeout(done, 300)); throw new Error('Saved to the site, but not to GitHub. Save again to retry.'); };

	let bio = $state(DEFAULT_HOME_ABOUT.bio);
	let links = $state(DEFAULT_HOME_ABOUT.links.map((link) => ({ ...link })));
</script>

<!-- What visitors get. -->
<Story asChild name="Visitor">
	<div style="max-width: var(--content-max-width); margin: 0 auto; padding: var(--space-6); font-weight: var(--fw-light); line-height: 1.6">
		<HomeAbout about={DEFAULT_HOME_ABOUT} html={draw(DEFAULT_HOME_ABOUT)} />
	</div>
</Story>

<!-- Each part has a pencil: the sections open in the rich editor, the h-card as fields. Saving changes the page. -->
<Story asChild name="Owner">
	<div style="max-width: var(--content-max-width); margin: 0 auto; padding: var(--space-6); font-weight: var(--fw-light); line-height: 1.6">
		<HomeAbout {about} html={draw(about)} editable {save} />
	</div>
</Story>

<!-- A save that didn't reach GitHub keeps the editor open and says so. -->
<Story asChild name="Save refused">
	<div style="max-width: var(--content-max-width); margin: 0 auto; padding: var(--space-6); font-weight: var(--fw-light); line-height: 1.6">
		<HomeAbout about={DEFAULT_HOME_ABOUT} html={draw(DEFAULT_HOME_ABOUT)} editable save={refuse} />
	</div>
</Story>

<!-- One section under another name, its first paragraph only, with the h-card; the editor still holds all of it. -->
<Story asChild name="First paragraph, renamed">
	<div style="max-width: 36rem; padding: var(--space-6); font-weight: var(--fw-light); line-height: 1.6">
		<HomeAbout {about} html={draw(about)} editable {save} parts={['currently', 'card']} titles={{ currently: 'Now' }} brief moreHref="#more" />
	</div>
</Story>

<Story asChild name="On a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="padding: var(--space-4); font-weight: var(--fw-light); line-height: 1.6">
		<HomeAbout {about} html={draw(about)} editable {save} />
	</div>
</Story>

<!-- The h-card's fields on their own: links are renamed, moved, removed and added. -->
<Story asChild name="Bio and links fields">
	<div style="max-width: 36rem; padding: var(--space-5)"><HCardFields bind:bio bind:links /></div>
</Story>
