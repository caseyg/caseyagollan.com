<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { InlineEdit, TextField } from '.';

	const { Story } = defineMeta({ title: 'Primitives/InlineEdit', component: InlineEdit, tags: ['!autodocs'] });

	let words = $state('Knowledge gardening in Obsidian, writing personal software.');
	let draft = $state('');
	let editing = $state(false);
	let busy = $state(false);

	async function save() {
		busy = true;
		await new Promise((done) => setTimeout(done, 400));
		words = draft;
		busy = false;
		editing = false;
	}
</script>

<!-- The pencil swaps the words for a field; Save (or ⌘↵) puts the new words back. -->
<Story asChild name="Editable">
	<div style="max-width: 28rem">
		<InlineEdit label="outside work" editable bind:editing {busy} canSave={!!draft.trim()} onedit={() => (draft = words)} onsave={save}>
			<p style="margin: 0; padding-right: var(--space-7)">{words}</p>
			{#snippet editor()}<TextField label="Outside work" hideLabel multiline bind:value={draft} />{/snippet}
		</InlineEdit>
	</div>
</Story>

<Story asChild name="Editing, save refused">
	<div style="max-width: 28rem">
		<InlineEdit label="outside work" editable editing error="That wasn’t saved. Try again in a moment.">
			<p>{words}</p>
			{#snippet editor()}<TextField label="Outside work" hideLabel multiline value={words} />{/snippet}
		</InlineEdit>
	</div>
</Story>

<!-- A visitor gets the words and nothing else. -->
<Story asChild name="Not editable">
	<div style="max-width: 28rem">
		<InlineEdit label="outside work">
			<p style="margin: 0">{words}</p>
			{#snippet editor()}{/snippet}
		</InlineEdit>
	</div>
</Story>
