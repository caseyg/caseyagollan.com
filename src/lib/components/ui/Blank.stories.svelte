<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Blank from './Blank.svelte';

	const { Story } = defineMeta({ title: 'Primitives/Blank', component: Blank, tags: ['!autodocs'] });
</script>

<!-- The place of something there is none of, as a year with no questions keeps its Questions section. -->
<Story asChild name="Empty"><div style="width:22rem"><Blank label="No questions in 2019" /></div></Story>
