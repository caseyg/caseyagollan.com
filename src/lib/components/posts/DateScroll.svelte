<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { DateScrubber } from '$lib/components/ui';
	import { firstAtOrBefore } from '$lib/date-scroll';

	interface Props {
		/** Every month the whole list has something in, as `YYYY-MM`, newest first. */
		months: string[];
		/** Adds all of the list that isn't there yet. Asked for once the scrubber is taken hold of. */
		onneed: () => Promise<void> | undefined;
		/** The list, newest first, each entry's element with its day in `data-date`. */
		children: Snippet;
	}

	let { months, onneed, children }: Props = $props();

	let seen = $state<string>();
	/** What was picked, shown until the page is scrolled some other way: the last months can't reach the top of the window. */
	let picked = $state<{ month: string; y: number }>();
	let held = $state(false);
	let busy = $state(false);
	let needed: Promise<void> | undefined;
	let going = 0;

	let list: HTMLElement;
	let entries: HTMLElement[] | undefined;
	const dated = () => (entries ??= [...list.querySelectorAll<HTMLElement>('[data-date]')]);
	/** Where an entry jumped to rests: under the navigation. */
	const line = () => parseFloat(getComputedStyle(list).scrollMarginTop) || 0;

	/** The month at the top of the window. Entries lie in order, so only a few need measuring. */
	function look() {
		const all = dated();
		if (!all.length) return;
		const top = line() - 1;
		let low = 0;
		let high = all.length - 1;
		while (low < high) {
			const middle = (low + high) >> 1;
			if (all[middle].getBoundingClientRect().top >= top) high = middle;
			else low = middle + 1;
		}
		seen = all[low].dataset.date?.slice(0, 7);
	}

	const follow: Attachment = () => {
		let asked = 0;
		const onscroll = () => {
			if (picked && !held && !busy && Math.abs(scrollY - picked.y) > 2) picked = undefined;
			asked ||= requestAnimationFrame(() => {
				asked = 0;
				if (!picked) look();
			});
		};
		const changes = new MutationObserver(() => (entries = undefined));
		changes.observe(list, { childList: true, subtree: true });
		addEventListener('scroll', onscroll, { passive: true });
		look();
		return () => {
			changes.disconnect();
			removeEventListener('scroll', onscroll);
			cancelAnimationFrame(asked);
			cancelAnimationFrame(going);
		};
	};

	/** Scrolls to the picked month, if the list has got that far. */
	function go() {
		if (!picked) return;
		const all = dated();
		const at = firstAtOrBefore(all.map((entry) => entry.dataset.date ?? ''), picked.month);
		if (!all[at]?.dataset.date?.startsWith(picked.month)) return;
		scrollBy({ top: all[at].getBoundingClientRect().top - line(), behavior: 'instant' });
		picked.y = scrollY;
	}

	/** Asks for what is missing. When nothing is, nothing changes: a spinner put in for one step of a drag has the browser style every entry again. */
	function need() {
		if (needed) return;
		const more = onneed();
		if (!more) return;
		busy = true;
		needed = more
			.then(tick)
			.then(() => new Promise(requestAnimationFrame))
			.then(go)
			.catch(() => {
				// Back to where the page is. The next hold asks again.
				picked = undefined;
			})
			.finally(() => {
				busy = false;
				needed = undefined;
			});
	}

	function pick(month: string) {
		picked = { month, y: scrollY };
		need();
		// One scroll a frame, however fast the drag.
		going ||= requestAnimationFrame(() => {
			going = 0;
			go();
		});
	}
</script>

<!--
	A long list, newest first, with a `DateScrubber` down the right edge that follows it and jumps to any
	month in it, those not loaded yet too.
-->
<div class="date-scroll" class:scrubbed={months.length > 1} bind:this={list} {@attach follow}>
	{@render children()}
</div>
{#if months.length > 1}
	<DateScrubber {months} month={picked?.month ?? seen ?? months[0]} onhold={need} onpick={pick} busy={busy && !!picked} bind:held />
{/if}

<style>
	.date-scroll {
		scroll-margin-top: calc(var(--nav-lane) + var(--space-3));
	}

	/* Room for the years, where they are always shown. */
	@media (hover: hover) and (pointer: fine) and (min-width: 900px) {
		.scrubbed {
			padding-inline-end: var(--space-6);
		}
	}
</style>
