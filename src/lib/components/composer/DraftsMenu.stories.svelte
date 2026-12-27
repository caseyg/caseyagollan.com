<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import DraftsMenu from './DraftsMenu.svelte';
	import ComposerBar from './ComposerBar.svelte';
	import Button from '../ui/Button.svelte';

	const { Story } = defineMeta({ title: 'Composer/DraftsMenu', component: DraftsMenu, tags: ['!autodocs'] });
	const composer = [
		{ id: '2026-11-25-note-1a2b3c4d', kind: 'note' as const, title: 'A thought about tables and areas', updated: '2026-11-25T18:20:00Z' },
		{ id: '2026-11-20-bookmark-5e6f7a8b', kind: 'bookmark' as const, title: 'https://indieweb.org/Micropub-extensions', updated: '2026-11-20T14:05:00Z' },
		// Written by another app, which doesn't say when: no date line.
		{ id: 'the-only-secure-computer-2ff69ef4', kind: 'article' as const, title: 'The only secure computer', updated: '' }
	];
	const content = { drafts: [
		{ path: '/2026/11/25/changelog/', folder: 'articles', title: '2026-11-25 Changelog', date: '2026-11-25T23:00:00-05:00', pull: { number: 21, title: 'Draft November 25 changelog' } },
		{ path: '/2025/09/07/testing-ia-writer-as-a/', folder: 'articles', title: 'Testing iA writer as a micropub client', date: '2025-09-07T14:09:09.524Z' }
	] };
	const series = Promise.resolve([{ key: 'indieweb', name: 'indieweb', refs: ['/2025/09/07/testing-ia-writer-as-a/', `draft:${composer[1].id}`] }]);
	// Never settles, as while GitHub is still answering.
	const waiting = new Promise<typeof content>(() => {});
</script>

<!-- The menu opens from the composer's bar; press the drafts icon to see each state. -->
{#snippet bar(args: Omit<import("svelte").ComponentProps<typeof DraftsMenu>, "csrf" | "ondelete" | "onmove">)}
	<ComposerBar close={{ href: '#', label: 'Close' }}>
		{#snippet tools()}<DraftsMenu csrf="story" ondelete={() => {}} onmove={() => {}} {...args} />{/snippet}
		{#snippet actions()}
			<Button>Save draft</Button>
			<Button variant="primary">Publish</Button>
		{/snippet}
	</ComposerBar>
{/snippet}

<!-- One list, last saved first, wherever each draft is kept; a pull request's draft says which. -->
<Story name="Composer and content drafts" args={{ drafts: composer, content, currentId: composer[0].id }} template={bar} />
<!-- Choose "Your own order": drafts in a series stand under its name. -->
<Story name="With series" args={{ drafts: composer, content, series, currentId: composer[0].id }} template={bar} />
<!-- The private drafts show at once; the content repository's join the list when GitHub answers. -->
<Story name="Looking on GitHub" args={{ drafts: composer, content: waiting }} template={bar} />
<Story name="Content drafts only" args={{ content }} template={bar} />
<Story name="Nothing saved" args={{ drafts: [], content: { drafts: [] } }} template={bar} />
<!-- A failed lookup lists what could be listed, with no error line. -->
<Story name="GitHub unavailable" args={{ drafts: composer, content: { drafts: [], error: 'Drafts in the content repository could not be loaded.' } }} template={bar} />
<Story name="Composer drafts only" args={{ drafts: composer }} template={bar} />
<!-- The drafts hub out of reach: every draft still listed, from its snapshots in the drafts folder, and why. -->
<Story name="Drafts hub unavailable" args={{ drafts: composer, content, error: 'The drafts hub did not accept the site’s sign-in.' }} template={bar} />
