<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Button from '../ui/Button.svelte';
	import CombineDrafts from './CombineDrafts.svelte';
	import { DEMO_DRAFTS } from '$lib/post-index';

	const { Story } = defineMeta({ title: 'Posts/CombineDrafts', component: CombineDrafts, tags: ['!autodocs'], parameters: { docs: { story: { height: '380px' } } } });
	const [into, from] = [DEMO_DRAFTS[6]!, DEMO_DRAFTS[5]!];
</script>

<script lang="ts">
	let plain = $state<CombineDrafts>();
	let noted = $state<CombineDrafts>();
	let became = $state('');
</script>

<!-- Asked when a draft is dropped onto another in the drafts list: the title, tags and type the two become. -->
<Story asChild name="Ask">
	<Button onclick={() => plain?.ask(from, into)}>Combine…</Button>
	<p>{became}</p>
	<CombineDrafts bind:this={plain} csrf="" sample={{}} oncombined={(item) => { became = item.title; }} />
</Story>

<!-- Where only one value can stand, the draft dropped on keeps its own and the question says so. -->
<Story asChild name="With something left out">
	<Button onclick={() => noted?.ask(from, into)}>Combine…</Button>
	<CombineDrafts bind:this={noted} csrf="" sample={{ notes: ['The slug stays “otso-remarkable”.', 'The second link moves to the text.'] }} oncombined={() => {}} />
</Story>
