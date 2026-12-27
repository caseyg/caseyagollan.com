<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import AuthorAsk from './AuthorAsk.svelte';

	const { Story } = defineMeta({ title: 'Composer/AuthorAsk', component: AuthorAsk, tags: ['!autodocs'] });
	const anchor = { x: 24, y: 24 };
	const onanswer = () => {};
</script>

<!-- Asked by the words just pasted into the rich editor; see it at work in Components/MarkdownEditor "Pasting". -->
<Story asChild name="After a paste">
	<AuthorAsk open {anchor} {onanswer} />
</Story>

<!-- A post whose AI attribution was written by hand: marking takes the words into it unless told not to. -->
<Story asChild name="With a written attribution">
	<AuthorAsk open {anchor} stated {onanswer} />
</Story>
