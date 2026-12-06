<script lang="ts">
	import { cleanMember, offerMembers, type Identity } from '$lib/people';
	import Button from '../ui/Button.svelte';
	import TextField from '../ui/TextField.svelte';

	interface Props {
		/** What the field is for; also its placeholder. */
		label: string;
		/** Called with a handle or site, cleaned, when one is entered. Answer false to refuse it. */
		onadd: (member: string) => boolean | void;
		/** Accounts and sites offered as the field is typed in. */
		known?: Identity[];
		/** Shows a button with these words beside the field; without it, Enter alone adds. */
		button?: string;
		/** Takes focus as it appears: a field opened by a button. */
		autofocus?: boolean;
		/** Escape, or leaving the field empty: for a field that can be put away. */
		oncancel?: () => void;
	}

	let { label, onadd, known = [], button, autofocus = false, oncancel }: Props = $props();

	const uid = $props.id();
	let typed = $state('');
	let refused = $state(false);
	// Only what fits the words so far is in the page, however many thousands are known.
	const offered = $derived(offerMembers(known, typed));

	function add(event: SubmitEvent) {
		event.preventDefault();
		// A name picked from the list stands for its account.
		const member = cleanMember(typed) ?? known.find((identity) => identity.name?.toLowerCase() === typed.trim().toLowerCase())?.id ?? null;
		refused = !!typed.trim() && (!member || onadd(member) === false);
		if (member && !refused) typed = '';
	}
</script>

<!-- A field that takes a handle, a domain or an address, offering the accounts and sites already known as it is typed in. -->
<form class="member-field" onsubmit={add}>
	<TextField {label} hideLabel bind:value={typed} placeholder={label} autocomplete="off" autocapitalize="off" spellcheck="false" list="{uid}-options" enterkeyhint="done" aria-invalid={refused || undefined} oninput={() => (refused = false)} {autofocus} onkeydown={(event: KeyboardEvent) => event.key === 'Escape' && oncancel?.()} onblur={() => !typed.trim() && oncancel?.()} />
	<datalist id="{uid}-options">
		{#each offered as option (option.id)}<option value={option.label} label={option.name}></option>{/each}
	</datalist>
	{#if button}<Button size="sm" type="submit" disabled={!typed.trim()}>{button}</Button>{/if}
</form>

<style>
	.member-field {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
	}

	.member-field > :global(:first-child) {
		flex: 1;
		min-width: 0;
	}
</style>
