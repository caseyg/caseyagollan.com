<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import OutlineField from './OutlineField.svelte';

	const { Story } = defineMeta({ title: 'Primitives/OutlineField', component: OutlineField, tags: ['!autodocs'] });

	let dropped = $state<string[]>([]);
</script>

<!-- Enter starts the next item, Tab and Shift+Tab move lines in and out, Escape leaves the field. -->
<Story asChild name="Outline">
	<div style="max-width: 32rem"><OutlineField label="Outline" value={'- I made\n- tea.\n  - a pot of\n  - tea,\n    - green tea,\n  - and drank it outside.\n'} /></div>
</Story>

<Story asChild name="Empty">
	<div style="max-width: 32rem"><OutlineField label="Outline" /></div>
</Story>

<!-- Files dragged over the text move the cursor to the word under the pointer; the names of what was dropped show below. -->
<Story asChild name="Taking dropped files">
	<div style="max-width: 32rem">
		<OutlineField label="Outline" value={'- Drop a picture\n- somewhere in these words.\n'} onfiles={(files) => (dropped = files.map((file) => file.name))} />
		<p>{dropped.join(', ')}</p>
	</div>
</Story>
