<script lang="ts">
	import { COMPOSER_KINDS, isComposerKind, type ComposerKind } from '$lib/composer-kinds';
	import { changeQuestion } from '$lib/post-type-change';
	import ConfirmDialog from '../ui/ConfirmDialog.svelte';
	import Icon from '../ui/Icon.svelte';
	import SelectMenu, { type MenuOption } from '../ui/SelectMenu.svelte';

	interface Props {
		/** The type the post is now. */
		kind: ComposerKind;
		/** Shown on the trigger before the type's name, such as “Edit”. */
		verb?: string;
		/**
		 * What changing to a type would lose or put somewhere else, a sentence each. With none the
		 * change is made at once; otherwise the sentences are shown and the change waits for an answer.
		 */
		notes?: (to: ComposerKind) => string[];
		/** Makes the change. Without it each type is a link to a new post of that type. */
		onchange?: (to: ComposerKind) => unknown;
	}

	let { kind, verb, notes, onchange }: Props = $props();

	const options: MenuOption[] = (Object.entries(COMPOSER_KINDS) as [ComposerKind, (typeof COMPOSER_KINDS)[ComposerKind]][])
		.map(([value, details]) => ({ value, label: details.label, title: details.hint, group: details.group, href: `/new/${value}/` }));
	const info = $derived(COMPOSER_KINDS[kind]);
	const current = $derived(verb ? `${verb} ${info.label.toLowerCase()}` : info.label);

	let asking = $state<{ to: ComposerKind; notes: string[] }>();
	let open = $state(false);

	function pick(option: MenuOption, event: MouseEvent) {
		// A click meant for a new tab still opens a new post of that type.
		if (!onchange || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !isComposerKind(option.value)) return;
		event.preventDefault();
		const to = option.value;
		if (to === kind) return;
		const found = notes?.(to) ?? [];
		if (found.length) { asking = { to, notes: found }; open = true; }
		else void onchange(to);
	}

	async function agree() {
		if (!asking) return;
		await onchange?.(asking.to);
		open = false;
	}
</script>

<!--
	The post-type menu at the start of the composer bar. Choosing a type changes the post being
	written to it, keeping what was typed. When something has no place in the new type, the change
	is put as a question first, saying what will happen to it.
-->
<SelectMenu variant="quiet" columns={2} reload label="Post type: {info.label}" {current} active={kind} {options} onpick={pick}>
	{#snippet icon(option)}<Icon name={COMPOSER_KINDS[option.value as ComposerKind].icon} size={18} />{/snippet}
</SelectMenu>
{#if asking}
	<ConfirmDialog bind:open title={changeQuestion(asking.to)} confirm="Change" onconfirm={agree}>
		{#each asking.notes as note (note)}<span class="post-type-note">{note}</span>{/each}
	</ConfirmDialog>
{/if}

<style>
	.post-type-note { display: block; }
	.post-type-note + .post-type-note { margin-top: var(--space-1); }
</style>
