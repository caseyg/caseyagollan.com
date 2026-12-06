<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import Button from './Button.svelte';
	import Gate from './Gate.svelte';
	import Notice from './Notice.svelte';
	import TextField from './TextField.svelte';

	const { Story } = defineMeta({ title: 'Primitives/Gate', component: Gate, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });
</script>

<!-- The one thing asked before a page opens, in the middle of the window. -->
<Story asChild name="Gate">
	<div style="padding: 0 var(--space-4)"><Gate title="Sign in to post"><Button variant="primary">Sign in with passkey</Button></Gate></div>
</Story>

<!-- An error sits above the way through, and a long title wraps in balance. -->
<Story asChild name="With an error">
	<div style="padding: 0 var(--space-4)">
		<Gate title="Sign in to syndicate this post">
			<Notice tone="error">Sign-in could not be completed. Please try again.</Notice>
			<Button variant="primary">Sign in with passkey</Button>
		</Gate>
	</div>
</Story>

<Story asChild name="With a field">
	<div style="padding: 0 var(--space-4)">
		<Gate title="Sign in">
			<TextField label="Setup token" id="gate-story-token" type="password" />
			<Button variant="primary">Create first passkey</Button>
		</Gate>
	</div>
</Story>

<Story asChild name="On a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="padding: 0 var(--space-4)"><Gate title="Sign in to post"><Button variant="primary">Sign in with passkey</Button></Gate></div>
</Story>
