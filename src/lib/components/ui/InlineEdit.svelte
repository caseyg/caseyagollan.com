<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Notice from './Notice.svelte';

	interface Props {
		/** What is edited, for the pencil's name: "Edit Currently". */
		label: string;
		/** Shows the pencil. Off, this is only its children. */
		editable?: boolean;
		editing?: boolean;
		busy?: boolean;
		/** Why the last save didn't go through. */
		error?: string;
		/** Off while what is typed can't be saved. */
		canSave?: boolean;
		onedit?: () => void;
		onsave?: () => void;
		oncancel?: () => void;
		/** What everyone sees. */
		children: Snippet;
		/** What takes its place while editing. */
		editor: Snippet;
	}

	let { label, editable = false, editing = $bindable(false), busy = false, error = '', canSave = true, onedit, onsave, oncancel, children, editor }: Props = $props();

	function edit() {
		editing = true;
		onedit?.();
	}

	function cancel() {
		editing = false;
		oncancel?.();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && canSave && !busy) {
			event.preventDefault();
			onsave?.();
		}
	}
</script>

<!--
	Something on a page that its owner changes where it stands: a pencil in its corner swaps it for
	an editor, with Save and Cancel under it (⌘↵ saves). Saving is the caller's; it sets `editing`
	off when done, or `error` to say why not.
-->
{#if editing}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="inline-edit editing" {onkeydown}>
		{@render editor()}
		{#if error}<Notice tone="error">{error}</Notice>{/if}
		<div class="actions">
			<Button variant="primary" size="sm" disabled={busy || !canSave} onclick={() => onsave?.()}>{busy ? 'Saving…' : 'Save'}</Button>
			<Button variant="quiet" size="sm" disabled={busy} onclick={cancel}>Cancel</Button>
		</div>
	</div>
{:else}
	<div class="inline-edit">
		{@render children()}
		{#if editable}<span class="pencil"><Button variant="icon" size="sm" icon="pencil" label="Edit {label}" onclick={edit} /></span>{/if}
	</div>
{/if}

<style>
	.inline-edit {
		position: relative;
	}

	.pencil {
		position: absolute;
		top: 0;
		right: 0;
	}

	.actions {
		display: flex;
		gap: var(--space-2);
		margin-top: var(--space-3);
	}
</style>
