<script lang="ts">
	import { Field, FieldDescription, FieldLabel } from '@ui-sdk/svelte/field';
	import { Input } from '@ui-sdk/svelte/input';
	import { Textarea } from '@ui-sdk/svelte/textarea';

	interface Props {
		label: string;
		value?: string;
		hint?: string;
		/** Keeps the label for assistive technology only, where a placeholder or the place says enough. */
		hideLabel?: boolean;
		/** Renders a textarea that grows with its text. */
		multiline?: boolean;
		/** Monospace, for tokens and other literal strings. */
		mono?: boolean;
		/** Selects the whole value when the field takes focus, so typing replaces it. For renaming. */
		selectOnFocus?: boolean;
		/** No box and no visible label, the text set against the end: a value typed into a `Row`, which names it. */
		bare?: boolean;
		/** Fills the box as a diff does: its value is new, or replaces another. */
		change?: 'added' | 'changed';
		[key: string]: unknown;
	}

	let { label, value = $bindable(''), hint, hideLabel = false, multiline = false, mono = false, selectOnFocus = false, bare = false, change, ...rest }: Props = $props();

	function onfocus(event: FocusEvent) {
		(rest.onfocus as ((event: FocusEvent) => void) | undefined)?.(event);
		if (!selectOnFocus) return;
		const control = event.currentTarget as HTMLInputElement | HTMLTextAreaElement;
		// A range, not select(): iOS Safari ignores select() on a field focused from code.
		const selectAll = () => {
			if (document.activeElement !== control) return;
			try {
				control.setSelectionRange(0, control.value.length);
			} catch {
				control.select();
			}
		};
		selectAll();
		// Again next frame, for a value that arrives as the field opens.
		requestAnimationFrame(selectAll);
	}
</script>

<Field class="text-field {bare ? 'text-field--bare' : ''} {change ? `text-field--${change}` : ''}">
	<FieldLabel class={hideLabel || bare ? 'visually-hidden' : 'text-field-label'}>{label}</FieldLabel>
	{#if multiline}
		<Textarea class="text-field-control {mono ? 'mono' : ''}" bind:value autoResize {...rest} {onfocus} />
	{:else}
		<Input class="text-field-control {mono ? 'mono' : ''}" bind:value {...rest} {onfocus} />
	{/if}
	{#if hint}<FieldDescription class="text-field-hint">{hint}</FieldDescription>{/if}
</Field>

<style>
	:global(.text-field) {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		margin: var(--space-3) 0;
	}

	:global(.text-field-label) {
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	:global(.text-field-control) {
		box-sizing: border-box;
		width: 100%;
		padding: 0.5rem 0.65rem;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		color: inherit;
		font: inherit;
		line-height: var(--lh-normal);
		transition: border-color var(--duration) var(--ease);
	}

	:global(.text-field-control:hover:not([data-disabled])),
	:global(.text-field-control:focus) {
		border-color: var(--text-primary);
	}

	:global(.text-field-control[data-disabled]) {
		opacity: 0.5;
	}

	:global(textarea.text-field-control) {
		min-height: 5rem;
		max-height: 20rem;
		resize: vertical;
	}

	:global(.text-field-control.mono) {
		font-family: var(--font-mono);
		font-size: 0.9em;
	}

	:global(.text-field--added .text-field-control) {
		background: var(--diff-added);
	}

	:global(.text-field--changed .text-field-control) {
		background: var(--diff-changed);
		color: var(--diff-changed-ink);
	}

	:global(.text-field--bare) {
		margin: 0;
	}

	:global(.text-field--bare .text-field-control) {
		padding: var(--space-1) 0;
		border: 0;
		border-radius: 0;
		background: transparent;
		text-align: end;
		outline: none;
		/* A date's own calendar mark is drawn light, for the site's gray ground. */
		color-scheme: dark;
	}

	:global(.text-field--bare .text-field-control::placeholder) {
		color: var(--text-muted);
		opacity: 1;
	}

	/* Safari centres a date's value in its own box. */
	:global(.text-field--bare .text-field-control::-webkit-date-and-time-value) {
		text-align: end;
	}

	:global(.text-field-hint) {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
	}
</style>
