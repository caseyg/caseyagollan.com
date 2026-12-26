<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TagPagesSwitch from './TagPagesSwitch.svelte';

	const { Story } = defineMeta({ title: 'Composer/TagPagesSwitch', component: TagPagesSwitch, tags: ['!autodocs'], args: { currentKey: 'c:demo-2', demo: true } });
</script>

<!-- In the hill chart panel of the composer and the post editor: lists the draft's working title on its tags' pages. -->
<Story name="Off" />
<Story name="On" args={{ demoShown: true }} />
