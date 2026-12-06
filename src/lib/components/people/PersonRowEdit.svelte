<script lang="ts">
	import type { Identity } from '$lib/people';
	import TextField from '../ui/TextField.svelte';
	import MemberField from './MemberField.svelte';

	interface Props {
		/** `rename` gives the person's name to type over; `add` takes a handle, a domain or an address. */
		mode: 'rename' | 'add';
		/** The name as it stands. */
		name: string;
		onrename: (name: string) => void;
		/** Answer false to refuse what was entered. */
		onadd: (member: string) => boolean | void;
		/** Enter, Escape, or leaving the field: it is put away. */
		onclose: () => void;
		/** Accounts and sites offered as the add field is typed in. */
		known?: Identity[];
	}

	let { mode, name, onrename, onadd, onclose, known = [] }: Props = $props();

	// svelte-ignore state_referenced_locally
	let typed = $state(name);
	let done = false;

	function finish(save: boolean) {
		if (done) return;
		done = true;
		const next = typed.replace(/\s+/g, ' ').trim();
		if (save && next && next !== name) onrename(next);
		onclose();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			finish(true);
		} else if (event.key === 'Escape') finish(false);
	}
</script>

<!-- A person's row in a table while it is changed in place: the name to type over (Enter or leaving saves, Escape doesn't), or a field that adds an account to them. -->
{#if mode === 'rename'}
	<TextField label="Name" hideLabel bind:value={typed} selectOnFocus autofocus autocomplete="off" enterkeyhint="done" {onkeydown} onblur={() => finish(true)} />
{:else}
	<MemberField label="Add a handle or URL to {name}" {known} autofocus oncancel={onclose} onadd={(member) => { const taken = onadd(member); if (taken !== false) onclose(); return taken; }} />
{/if}
