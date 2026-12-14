<script lang="ts">
	import type { When } from '$lib/post-facts';

	/**
	 * A start and maybe an end, as `dt-` properties: "Wed, Dec 16, 2026 · 10:00 AM – 5:00 PM UTC−5".
	 * The end's date is said only when it differs; the offset once, when both share it.
	 */
	interface Props {
		start: When;
		end?: When;
		/** Property names, `start`/`end` for events, `departure`/`arrival` for legs. */
		names?: [string, string];
	}

	let { start, end, names = ['start', 'end'] }: Props = $props();
	const day = (w: When) => `${w.weekday}, ${w.month} ${w.day}, ${w.year}`;
	const sameDay = $derived(!!end && day(end) === day(start));
	const sameOffset = $derived(!!end && end.offset === start.offset);
</script>

<time class="dt-{names[0]}" datetime={start.value}>{[day(start), start.time].filter(Boolean).join(' · ')}{start.offset && !(end && sameOffset) ? ` ${start.offset}` : ''}</time>{#if end}{' – '}<time class="dt-{names[1]}" datetime={end.value}>{[sameDay ? '' : day(end), end.time].filter(Boolean).join(' · ')}{end.offset ? ` ${end.offset}` : ''}</time>{/if}
