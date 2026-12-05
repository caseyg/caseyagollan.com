<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Icon, { ICONS, type IconName } from '../ui/Icon.svelte';
	import ComposerBar from './ComposerBar.svelte';
	import ComposerMore, { type ComposerLink } from './ComposerMore.svelte';
	import DraftsMenu from './DraftsMenu.svelte';
	import HillMenu from './HillMenu.svelte';
	import PostTypeMenu from './PostTypeMenu.svelte';
	import Button from '../ui/Button.svelte';
	import ComposerToolbar from './ComposerToolbar.svelte';
	import CheckboxGroup from '../ui/CheckboxGroup.svelte';
	import ToggleChip from '../ui/ToggleChip.svelte';

	const { Story } = defineMeta({ title: 'Composer/Parts', tags: ['!autodocs'] });
	const names = Object.keys(ICONS) as IconName[];
	const links: ComposerLink[] = [
		{ label: 'Open on GitHub', icon: 'github', href: 'https://github.com/', external: true },
		{ label: 'Syndicate', icon: 'share', href: '#' }
	];
	const drafts = [
		{ id: '20261125-1a2b3c4d', kind: 'note' as const, title: 'A thought about tables and areas', updated: '2026-11-25T18:20:00Z' },
		{ id: '20261120-5e6f7a8b', kind: 'bookmark' as const, title: 'https://indieweb.org/Micropub-extensions', updated: '2026-11-20T14:05:00Z' }
	];
	const openMore = async ({ canvasElement }: { canvasElement: HTMLElement }) => canvasElement.querySelector<HTMLElement>('.more-menu button')?.click();
	const askDelete = async (context: { canvasElement: HTMLElement }) => {
		await openMore(context);
		await new Promise((done) => setTimeout(done, 200));
		[...document.querySelectorAll<HTMLElement>('.context-menu-item')].find((item) => item.textContent?.includes('Delete'))?.click();
	};
</script>

<Story name="Icons">
	<ul class="icons">
		{#each names as name (name)}<li><Icon {name} /><code>{name}</code></li>{/each}
	</ul>
</Story>

<Story name="Buttons">
	<div class="row">
		<Button variant="icon" icon="close" label="Close" />
		<Button variant="icon" icon="hash" label="Add tags" />
		<Button variant="icon" icon="pin" label="Location" pressed />
		<Button variant="icon" size="sm" icon="close" label="Discard" />
		<Button>Save draft</Button>
		<Button variant="quiet" icon="plus">Add leg</Button>
		<Button variant="primary">Publish</Button>
		<Button variant="primary" disabled>Posting…</Button>
	</div>
</Story>

<!-- A published post's editor: where you are on the left, ⋯ for what is done less often, one button that saves. -->
<Story name="Bar">
	<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit note" icon="note">
		{#snippet tools()}<ComposerMore {links} />{/snippet}
		{#snippet actions()}<Button variant="primary">Save</Button>{/snippet}
	</ComposerBar>
</Story>

<!-- A draft's editor: the hill chart, then ⋯ with Delete draft after a separator. Save draft and Publish are one height. -->
<Story name="Bar, editing a draft">
	<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit article" icon="article">
		{#snippet tools()}
			<HillMenu demo currentKey="c:demo-2" />
			<ComposerMore {links} draft={{ title: 'Notes toward a slower web' }} ondelete={() => {}} />
		{/snippet}
		{#snippet actions()}
			<Button>Save draft</Button>
			<Button variant="primary">Publish</Button>
		{/snippet}
	</ComposerBar>
</Story>

<Story name="Bar, More open" play={openMore}>
	<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit article" icon="article">
		{#snippet tools()}
			<HillMenu demo currentKey="c:demo-2" />
			<ComposerMore {links} draft={{ title: 'Notes toward a slower web' }} ondelete={() => {}} />
		{/snippet}
		{#snippet actions()}
			<Button>Save draft</Button>
			<Button variant="primary">Publish</Button>
		{/snippet}
	</ComposerBar>
</Story>

<!-- Delete draft asks first. -->
<Story name="Bar, deleting a draft" play={askDelete}>
	<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit article" icon="article">
		{#snippet tools()}<ComposerMore {links} draft={{ title: 'Notes toward a slower web' }} ondelete={() => {}} />{/snippet}
		{#snippet actions()}
			<Button>Save draft</Button>
			<Button variant="primary">Publish</Button>
		{/snippet}
	</ComposerBar>
</Story>

<!-- A published post's ⋯: Unpublish, then Delete post. -->
<Story name="Bar, More open on a post" play={openMore}>
	<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit note" icon="note">
		{#snippet tools()}<ComposerMore {links} post={{ title: 'Notes toward a slower web' }} onunpublish={() => {}} ondelete={() => {}} />{/snippet}
		{#snippet actions()}<Button variant="primary">Save</Button>{/snippet}
	</ComposerBar>
</Story>

<!-- Delete post asks the same way as Delete draft. -->
<Story name="Bar, deleting a post" play={askDelete}>
	<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit note" icon="note">
		{#snippet tools()}<ComposerMore {links} post={{ title: 'Notes toward a slower web' }} onunpublish={() => {}} ondelete={() => {}} />{/snippet}
		{#snippet actions()}<Button variant="primary">Save</Button>{/snippet}
	</ComposerBar>
</Story>

<!-- The composer at /new with a saved draft open: the post-type menu in place of a title, drafts beside the hill chart. -->
<Story name="Bar, composing">
	<ComposerBar close={{ href: '#', label: 'Close' }}>
		<PostTypeMenu kind="note" onchange={() => {}} />
		{#snippet tools()}
			<HillMenu demo />
			<DraftsMenu csrf="story" drafts={drafts} currentId={drafts[0].id} ondelete={() => {}} />
			<ComposerMore draft={{ title: drafts[0].title }} ondelete={() => {}} />
		{/snippet}
		{#snippet actions()}
			<Button>Save draft</Button>
			<Button variant="primary">Publish</Button>
		{/snippet}
	</ComposerBar>
</Story>

<!-- On a phone the groups close up and a long name is cut short. -->
<Story name="Bar, on a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="max-width: 22rem;">
		<ComposerBar close={{ href: '#', label: 'Back to the post' }} title="Edit collection" icon="layers">
			{#snippet tools()}
				<HillMenu demo />
				<ComposerMore {links} draft={{ title: 'Notes toward a slower web' }} ondelete={() => {}} />
			{/snippet}
			{#snippet actions()}
				<Button>Save draft</Button>
				<Button variant="primary">Publish</Button>
			{/snippet}
		</ComposerBar>
	</div>
</Story>

<script lang="ts">
	let targets = $state(['bluesky']);
</script>

<Story name="Chips">
	<CheckboxGroup layout="row" label="Post to" name="targets" bind:value={targets}>
		<ToggleChip value="bluesky">Bluesky</ToggleChip>
		<ToggleChip value="mastodon">Mastodon</ToggleChip>
		<ToggleChip value="off" disabled>Disabled</ToggleChip>
	</CheckboxGroup>
</Story>

<Story name="Toolbar">
	<ComposerToolbar>
		<Button variant="icon" icon="image" label="Add photos" />
		<Button variant="icon" icon="pin" label="Location" pressed />
		<Button variant="icon" icon="hash" label="Tags" />
		<Button variant="icon" icon="sliders" label="More options" />
		{#snippet end()}<ToggleChip value="bluesky" pressed>Bluesky</ToggleChip><small>128/300</small>{/snippet}
	</ComposerToolbar>
</Story>

<style>
	.icons { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: var(--space-3); margin: 0; padding: 0; list-style: none; }
	.icons li { display: flex; flex-direction: column; align-items: center; gap: var(--space-1); }
	.icons code { color: var(--text-muted); font-size: var(--fs-xs); }
	.row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
</style>
