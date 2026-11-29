<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import EditableEmbed from './EditableEmbed.svelte';
	import { Prose } from '$lib/components/ui';

	// Storybook has no tables of its own to frame.
	const src = `data:text/html,${encodeURIComponent('<body style="margin:0;display:grid;place-items:center;height:100vh;background:#808080;color:#fff;font:14px sans-serif">The table</body>')}`;

	const { Story } = defineMeta({ title: 'Composer/EditableEmbed', component: EditableEmbed, tags: ['!autodocs'] });
</script>

{#snippet text()}
	<p>A table's address on a line of its own is drawn as the table, in the editor as on the post.</p>
{/snippet}

<Story asChild name="A table">
	<Prose>{@render text()}<EditableEmbed table="2f1r36162t" {src} /></Prose>
</Story>

<Story asChild name="Selected">
	<Prose><p>&nbsp;</p>{@render text()}<EditableEmbed table="2f1r36162t" {src} selected /></Prose>
</Story>
