<script lang="ts">
	import { Button, ChoiceMenu, Popover, Row, RowList, Switch } from '$lib/components/ui';
	import ModelField from '$lib/components/ModelField.svelte';
	import { liveModels } from '$lib/ai-models-live.svelte';
	import { AI_PROVIDERS, aiAuthor, aiProvider } from '$lib/ai-providers';

	interface Props {
		open?: boolean;
		/** Where the words end, for the panel to open by. */
		anchor?: { x: number; y: number } | null;
		/** Whether the post's AI attribution was written by hand, so whether a mark should change it is asked too. */
		stated?: boolean;
		/** Who wrote the words: an AI as its mark names it, or `null` for the writer. `update` is whether a hand-written attribution should take the mark in. */
		onanswer: (by: string | null, update: boolean) => void;
	}

	let { open = $bindable(false), anchor = null, stated = false, onanswer }: Props = $props();

	// The answer before this one is the likeliest again.
	const KEPT = 'ai-author';
	let provider = $state('');
	let model = $state('');
	let update = $state(true);
	let answered = false;
	$effect.pre(() => {
		if (!open) return;
		answered = false;
		update = true;
		try { ({ provider = '', model = '' } = JSON.parse(localStorage.getItem(KEPT) ?? '{}')); } catch { /* Asked afresh. */ }
	});

	function answer(by: string | null) {
		if (answered) return;
		answered = true;
		open = false;
		if (by !== null) try { localStorage.setItem(KEPT, JSON.stringify({ provider, model: model.trim() })); } catch { /* Not remembered. */ }
		onanswer(by, by !== null && stated && update);
	}
	// Closed without an answer, by Escape or a press elsewhere: the words stay the writer's.
	let wasOpen = false;
	$effect(() => {
		if (wasOpen && !open) answer(null);
		wasOpen = open;
	});

	const providers = [{ value: '', label: 'Not named' }, ...AI_PROVIDERS.map((name) => ({ value: name, label: name }))];
	function pick(next: string) {
		// A model is one provider's: another's doesn't stay beside the new name.
		if (aiProvider(model, liveModels.providers) !== next) model = '';
		provider = next;
	}

	/** The panel itself has the focus at first: Return is its Mark button, and typing on from the paste goes on in the text. */
	function onkeydown(event: KeyboardEvent) {
		const form = event.currentTarget as HTMLFormElement;
		const target = event.target as HTMLElement;
		if (target === form && event.key === 'Enter') { event.preventDefault(); form.requestSubmit(); return; }
		if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey || target.closest('input, [role="menu"]')) return;
		// Space presses a button it is on.
		if (event.key === ' ' && target !== form) return;
		answer(null);
	}
</script>

<!--
	Asked when text is pasted into the rich editor: whether an AI wrote it and, if so, whose model.
	Return marks the words as the last ones were, and Escape, or typing on, leaves them the writer's.
-->
<Popover label="Did an AI write this?" hideTitle={false} {anchor} bind:open initialFocus=".author-ask">
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<form class="author-ask" tabindex="-1" onsubmit={(event) => { event.preventDefault(); event.stopPropagation(); answer(aiAuthor(provider, model)); }} {onkeydown}>
		<RowList label="Who wrote this" flush>
			<Row title="Provider">{#snippet action()}<ChoiceMenu label="Provider" text choices={providers} value={provider} onchange={pick} />{/snippet}</Row>
			<Row title="Model" fill>{#snippet action()}<ModelField bare provider={provider || undefined} bind:value={() => model, (next) => { model = next; provider = aiProvider(next, liveModels.providers) ?? provider; }} placeholder="Not named" />{/snippet}</Row>
			{#if stated}<Row title="Update AI attribution">{#snippet action()}<Switch bind:checked={update} aria-label="Update AI attribution" />{/snippet}</Row>{/if}
		</RowList>
		<div class="answers">
			<Button size="sm" onclick={() => answer(null)}>No, I did</Button>
			<Button size="sm" variant="primary" type="submit">Mark as AI</Button>
		</div>
	</form>
</Popover>

<style>
	.author-ask {
		width: min(20rem, calc(100vw - 2rem));
		padding: 0 var(--space-2) var(--space-2);
		outline: 0;
		font-size: var(--fs-sm);
	}

	.author-ask :global(.row-title) {
		color: var(--text-secondary);
		font-weight: var(--fw-regular);
		white-space: nowrap;
	}

	/* A menu's chevron, not its hover ground, lines up with the controls under it. */
	.author-ask :global(.choice-menu-text) {
		position: relative;
		inset-inline-end: calc(-1 * var(--space-2));
	}

	.answers {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
		padding-top: var(--space-2);
	}
</style>
