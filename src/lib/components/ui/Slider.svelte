<script lang="ts">
	import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/svelte/slider';

	interface Props {
		/** Supports bind:value. */
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		/** Names the thumb for assistive technology, such as “Version”. */
		label: string;
		/** What the value is in words, read out in place of the number: “28 Nov, 14:32”. */
		valueText?: string;
		disabled?: boolean;
		/** A vertical one grows upward and takes the height it is given. */
		orientation?: 'horizontal' | 'vertical';
		/** How many steps Page Up and Page Down move. */
		largeStep?: number;
		onchange?: (value: number) => void;
		class?: string;
	}

	let { value = $bindable(0), min = 0, max = 100, step = 1, label, valueText, disabled = false, orientation = 'horizontal', largeStep, onchange, class: className = '' }: Props = $props();
</script>

<!-- One number picked along a line, by dragging the thumb, pressing the line, or the arrow keys. It takes the width it is given. -->
<Slider class="slider slider--{orientation} {className}" bind:value {min} {max} {step} {largeStep} {orientation} {disabled} format={valueText === undefined ? undefined : () => valueText} onValueChange={(next) => onchange?.(Number(next))}>
	<SliderControl class="slider-control">
		<SliderTrack class="slider-track">
			<SliderIndicator class="slider-indicator" />
			<SliderThumb class="slider-thumb" aria-label={label} />
		</SliderTrack>
	</SliderControl>
</Slider>

<style>
	:global(.slider) {
		display: block;
		min-width: 4rem;
	}

	/* Taller than the line, so a press near it lands. */
	:global(.slider-control) {
		display: flex;
		align-items: center;
		height: 1.5rem;
		/* Half a thumb at each end, so the thumb stays inside at the ends. */
		padding: 0 0.4375rem;
		cursor: pointer;
		touch-action: none;
	}

	:global(.slider-track) {
		position: relative;
		width: 100%;
		height: 4px;
		border-radius: var(--radius-full);
		background: var(--border-strong);
	}

	:global(.slider--vertical) {
		min-width: 0;
		height: 100%;
	}

	:global(.slider--vertical .slider-control) {
		justify-content: center;
		align-items: stretch;
		width: 1.5rem;
		height: 100%;
		box-sizing: border-box;
		padding: 0.4375rem 0;
	}

	:global(.slider--vertical .slider-track) {
		width: 4px;
		height: 100%;
	}

	:global(.slider--vertical .slider-indicator) {
		width: 100%;
		height: auto;
	}

	:global(.slider-indicator) {
		height: 100%;
		border-radius: inherit;
		background: var(--text-secondary);
	}

	:global(.slider-thumb) {
		width: 0.875rem;
		height: 0.875rem;
		border-radius: var(--radius-full);
		background: var(--text-primary);
		box-shadow: 0 1px 4px rgb(0 0 0 / 0.3);
	}

	:global(.slider-thumb:has(:focus-visible)) {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	:global(.slider[data-disabled] .slider-control) {
		cursor: default;
		opacity: 0.5;
	}
</style>
