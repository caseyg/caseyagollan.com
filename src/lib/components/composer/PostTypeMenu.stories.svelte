<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { ComposerFields, ComposerKind } from '$lib/composer-kinds';
	import { convertFields } from '$lib/post-type-change';
	import ComposerBar from './ComposerBar.svelte';
	import PostTypeMenu from './PostTypeMenu.svelte';
	import Button from '../ui/Button.svelte';

	const { Story } = defineMeta({ title: 'Composer/PostTypeMenu', tags: ['!autodocs'], parameters: { docs: { story: { height: '520px' } } } });

	// What is typed into each story's post; the menu is told what a change would do to it by the same rules the composer uses.
	const article: ComposerFields = { name: 'Notes toward a slower web', summary: 'Why I stopped refreshing.', content: 'It began with a broken feed reader.', format: 'markdown', category: 'web' };
	const photo: ComposerFields = { content: 'The view from the ferry.', photo: ['https://files.example/a.jpg', 'https://files.example/b.jpg'], location: 'Staten Island Ferry' };
	const quotation: ComposerFields = { quote: 'The street finds its own uses for things.', 'cite-author': 'William Gibson', 'cite-name': 'Burning Chrome', content: 'Still true.' };
	const notesFor = (kind: ComposerKind, fields: ComposerFields) => (to: ComposerKind) => convertFields(kind, to, fields).notes;

	const pick = (label: string) => async ({ canvasElement }: { canvasElement: HTMLElement }) => {
		canvasElement.querySelector<HTMLElement>('.select-menu-trigger')?.click();
		await new Promise((done) => setTimeout(done, 250));
		[...document.querySelectorAll<HTMLElement>('.select-menu-item')].find((item) => item.textContent?.trim() === label)?.click();
	};
	const open = async ({ canvasElement }: { canvasElement: HTMLElement }) => canvasElement.querySelector<HTMLElement>('.select-menu-trigger')?.click();
</script>

<script lang="ts">
	let kind = $state<ComposerKind>('article');
	let editing = $state<ComposerKind>('photo');
	let quoting = $state<ComposerKind>('quotation');
</script>

<!-- The composer's bar: choosing a type changes the post being written. A note to an article loses nothing, so it changes at once. -->
<Story name="Composing">
	<ComposerBar close={{ href: '#', label: 'Close' }}>
		<PostTypeMenu {kind} notes={notesFor(kind, article)} onchange={(to) => { kind = to; }} />
		{#snippet actions()}<Button>Save draft</Button><Button variant="primary">Publish</Button>{/snippet}
	</ComposerBar>
</Story>

<Story name="Menu open" play={open}>
	<ComposerBar close={{ href: '#', label: 'Close' }}>
		<PostTypeMenu kind="note" onchange={() => {}} />
	</ComposerBar>
</Story>

<!-- An article has a title and a summary a note has no fields for: the change waits for an answer. -->
<Story name="Asking, a title with no field" play={pick('Note')}>
	<ComposerBar close={{ href: '#', label: 'Close' }}>
		<PostTypeMenu {kind} notes={notesFor(kind, article)} onchange={(to) => { kind = to; }} />
	</ComposerBar>
</Story>

<!-- The post editor's bar, for a stored post: the type follows “Edit”. A like holds neither photos nor text. -->
<Story name="Asking, in the post editor" play={pick('Like')}>
	<ComposerBar close={{ href: '#', label: 'Back to the post' }}>
		<PostTypeMenu kind={editing} verb="Edit" notes={(to) => [...notesFor(editing, photo)(to), 'Its copies on other sites stay as they are.']} onchange={(to) => { editing = to; }} />
		{#snippet actions()}<Button variant="primary">Save</Button>{/snippet}
	</ComposerBar>
</Story>

<!-- A quotation leaving its own type is kept in the text as a block quote. -->
<Story name="Asking, a quotation" play={pick('Bookmark')}>
	<ComposerBar close={{ href: '#', label: 'Close' }}>
		<PostTypeMenu kind={quoting} notes={notesFor(quoting, quotation)} onchange={(to) => { quoting = to; }} />
	</ComposerBar>
</Story>

<Story name="On a phone" globals={{ viewport: { value: 'mobile1' } }} play={pick('Like')}>
	<div style="max-width: 22rem;">
		<ComposerBar close={{ href: '#', label: 'Close' }}>
			<PostTypeMenu kind={editing} notes={notesFor(editing, photo)} onchange={(to) => { editing = to; }} />
			{#snippet actions()}<Button>Save draft</Button><Button variant="primary">Publish</Button>{/snippet}
		</ComposerBar>
	</div>
</Story>
