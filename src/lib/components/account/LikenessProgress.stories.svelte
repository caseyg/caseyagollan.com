<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import LikenessProgress from './LikenessProgress.svelte';

	const { Story } = defineMeta({ title: 'Site/LikenessProgress', component: LikenessProgress });
</script>

<!-- On /account beneath Words in pictures: both kinds of vector part way, with the model's own token counts in. -->
<Story name="Under way" args={{ likeness: { text: { total: 61_240, done: 18_420, counted: 2_880, tokens: 3_960_000 }, images: { total: 54_662, done: 7_130, failed: 412, counted: 96, tokens: 24_900, shrunk: 7 } } }} />

<!-- Before the model has said what a document comes to: the cost goes by a usual size. -->
<Story name="Nothing counted yet" args={{ likeness: { text: { total: 61_240, done: 40, counted: 0, tokens: 0 }, images: { total: 54_662, done: 0, failed: 0, counted: 0, tokens: 0 } } }} />

<!-- All done: the bars rest. -->
<Story name="All embedded" args={{ likeness: { text: { total: 61_240, done: 61_240, counted: 61_240, tokens: 84_000_000 }, images: { total: 54_662, done: 49_870, failed: 4_792, counted: 42_740, tokens: 11_100_000, shrunk: 2_950 } } }} />
