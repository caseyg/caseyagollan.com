<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { Field, FieldLabel } from '@ui-sdk/svelte/field';
	import type { ComponentProps } from 'svelte';
	import HandleInput from './HandleInput.svelte';
	import { actorsStandIn } from './subscribeStandIn';
	import './TextField.svelte';

	const { Story } = defineMeta({
		title: 'Primitives/HandleInput',
		component: HandleInput,
		parameters: { docs: { story: { height: '320px' } } },
		args: { search: actorsStandIn, placeholder: 'Email or @handle' }
	});

	const type = (text: string) => async ({ canvasElement, userEvent }: { canvasElement: HTMLElement; userEvent: { type(target: Element, text: string): Promise<void> } }) => {
		await userEvent.type(canvasElement.querySelector('input')!, text);
	};
</script>

{#snippet template(args: ComponentProps<typeof HandleInput>)}
	<div style="width: 18rem">
		<Field><FieldLabel>Account</FieldLabel><HandleInput {...args} /></Field>
	</div>
{/snippet}

<!-- Accounts from Bluesky's public search, asked for once two letters are typed. Here the search is stood in for. -->
<Story name="Default" {template} />

<Story name="Suggesting" {template} play={type('@rea')} />

<!-- An @ inside makes it an email address: nothing is offered and nothing is searched. -->
<Story name="Email address" {template} play={type('reader@exam')} />

<Story name="Nobody found" {template} args={{ search: async () => [] }} play={type('zzzz')} />
