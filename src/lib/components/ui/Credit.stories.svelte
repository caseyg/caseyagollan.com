<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Credit from './Credit.svelte';

	const { Story } = defineMeta({ title: 'Primitives/Credit', component: Credit, tags: ['!autodocs'] });
</script>

<!-- What a page owes to, in one quiet line at its foot. -->
<Story asChild name="With links"><Credit>Inspired by <a href="#unsung">Unsung</a> and <a href="#anisota">Anisota</a></Credit></Story>
<Story asChild name="Plain"><Credit>Inspired by a walk</Credit></Story>
