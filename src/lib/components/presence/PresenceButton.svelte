<script lang="ts">
	import { FloatingButton, type FloatingCorner } from '$lib/components/ui';
	import type { Followable } from '$lib/here.svelte';
	import PresencePeople from './PresencePeople.svelte';

	interface Props {
		/** Other people on the table. */
		others: number;
		/** The others whose view can be followed, each shown in their color. */
		people?: Followable[];
		/** One of them was pressed: follow their view, or stop if it is being followed. */
		onfollow?: (id: string) => void;
		/** The corner it floats in, beside the chat's button when that is there too. Leave out to show it in place. */
		corner?: FloatingCorner;
	}

	let { others, people = [], onfollow, corner }: Props = $props();
</script>

{#snippet faces()}<PresencePeople {people} {onfollow} />{/snippet}

<!-- How many others have this table open. Those whose view can be followed stand beside it. -->
<FloatingButton class="presence" icon="eye" {corner} beside disabled lead={people.length ? faces : undefined}>
	{others === 1 ? '1 other here' : `${others} others here`}
</FloatingButton>

<style>
	/* It only says who is here, so it isn't drawn as switched off. */
	:global(.presence .button[data-disabled]) {
		opacity: 1;
		cursor: default;
	}
</style>
