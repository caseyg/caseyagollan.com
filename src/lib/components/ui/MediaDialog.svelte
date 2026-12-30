<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/svelte/dialog';
	import Notice from './Notice.svelte';
	// The answers are drawn as buttons, whose styles live with Button.
	import './Button.svelte';

	interface Props {
		open?: boolean;
		/** What it is for, for assistive technology: “Crop”. */
		title: string;
		/** What went wrong, shown over the answers. */
		error?: string;
		/** There is nothing to be done with yet, or it is being done. */
		waiting?: boolean;
		ondone: () => void;
		/** What is worked on. */
		children: Snippet;
		/** Choices beside the answers. */
		tools?: Snippet;
	}

	let { open = $bindable(false), title, error = '', waiting = false, ondone, children, tools }: Props = $props();
</script>

<!-- The dialog a picture or a video is worked on in: what is worked on, then its choices with Cancel and Done. -->
<Dialog bind:open>
	<DialogBackdrop class="media-dialog-backdrop" />
	<DialogContent class="media-dialog">
		<DialogTitle class="visually-hidden">{title}</DialogTitle>
		{@render children()}
		{#if error}<Notice tone="error">{error}</Notice>{/if}
		<div class="foot">
			{@render tools?.()}
			<div class="answers">
				<DialogClose class="button button--secondary button--md">Cancel</DialogClose>
				<button type="button" class="button button--primary button--md" disabled={waiting} onclick={ondone}>Done</button>
			</div>
		</div>
	</DialogContent>
</Dialog>

<style>
	:global(.media-dialog-backdrop) {
		position: fixed;
		inset: 0;
		background: rgb(0 0 0 / 0.35);
		transition: opacity 150ms var(--ease-out);
	}

	:global(.media-dialog) {
		position: fixed;
		inset: 0;
		box-sizing: border-box;
		width: min(48rem, calc(100vw - 2 * var(--space-3)));
		max-width: none;
		height: fit-content;
		max-height: calc(100dvh - 2 * var(--space-3));
		margin: auto;
		padding: var(--space-3);
		overflow: auto;
		/* A drag that runs out of room here never scrolls the page behind. */
		overscroll-behavior: contain;
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: var(--fs-base);
		line-height: var(--lh-normal);
		box-shadow: 0 1rem 3rem rgb(0 0 0 / 0.35);
		transition: opacity 150ms var(--ease-out), scale 150ms var(--ease-out);
	}

	:global(.media-dialog-backdrop:is([data-starting-style], [data-ending-style])),
	:global(.media-dialog:is([data-starting-style], [data-ending-style])) {
		opacity: 0;
	}

	:global(.media-dialog:is([data-starting-style], [data-ending-style])) {
		scale: 0.97;
	}

	.foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin-top: var(--space-3);
	}

	.answers {
		display: flex;
		gap: var(--space-2);
		margin-left: auto;
	}

	@media (prefers-reduced-motion: reduce) {
		:global(.media-dialog-backdrop),
		:global(.media-dialog) {
			transition: none;
		}
	}
</style>
