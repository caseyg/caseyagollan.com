<script lang="ts">
	import { ProgressBar, Section } from '$lib/components/ui';
	import type { PictureReading } from '$lib/source-status';

	interface Props {
		/** How far the vectors for words and for pictures have got. */
		likeness: NonNullable<PictureReading['likeness']>;
		/** Dollars per million tokens the embedding model costs. */
		price?: number;
		/** Dollars to shrink a thousand pictures before they are embedded. */
		shrink?: number;
	}

	let { likeness, price = 0.0017, shrink = 0.5 }: Props = $props();

	/** Tokens a document's words and a picture come to, until the model's own count is in. */
	const USUAL = { text: 1500, images: 260 };
	const dollars = (value: number) => (value < 0.01 ? 'under $0.01' : `about $${value.toFixed(2)}`);
	const each = (part: { counted: number; tokens: number }, usual: number) => ((part.counted ? part.tokens / part.counted : usual) * price) / 1_000_000;
	const rows = $derived.by(() => {
		const { text, images } = likeness;
		// Pictures made into vectors before counting began were all shrunk; since then only those too big to send as they are.
		const small = shrink / 1000, share = images.counted && images.shrunk !== undefined ? images.shrunk / images.counted : 1;
		const before = Math.max(images.done - images.counted, 0), since = images.done - before;
		const parts = [
			{ name: 'Words', label: 'Embedding words', done: text.done, total: text.total, tried: text.done, failed: 0, spent: each(text, USUAL.text) * text.done, each: each(text, USUAL.text) },
			{ name: 'Pictures', label: 'Embedding pictures', done: images.done, total: images.total, tried: images.done + images.failed, failed: images.failed, spent: each(images, USUAL.images) * images.done + small * (before + since * share), each: each(images, USUAL.images) + small * share }
		];
		return parts.map((part) => {
			const left = Math.max(part.total - part.tried, 0);
			return {
				...part,
				left,
				counts: `${part.done.toLocaleString()} of ${part.total.toLocaleString()}${part.failed ? `, ${part.failed.toLocaleString()} that couldn’t be fetched` : ''}`,
				cost: `So far ${dollars(part.spent)}.${left ? ` The ${left.toLocaleString()} left would cost ${dollars(part.each * left)}.` : ''}`
			};
		});
	});
</script>

<Section title="Likeness">
	<dl class="parts">
		{#each rows as row (row.name)}
			<div class="part">
				<dt>{row.name}</dt>
				<dd>
					<span aria-live="polite">{row.counts}</span>
					<ProgressBar value={row.total ? row.tried / row.total : 1} label={row.label} waiting={!row.left} />
					<span class="hint">{row.cost}</span>
				</dd>
			</div>
		{/each}
	</dl>
</Section>

<style>
	.parts {
		display: grid;
		gap: var(--space-3);
		inline-size: 26rem;
		max-inline-size: 100%;
		margin: var(--space-2) 0;
	}

	.part {
		display: grid;
		gap: var(--space-1);
	}

	dt {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: 600;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	dd {
		display: grid;
		gap: var(--space-1);
		margin: 0;
	}

	.hint {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
</style>
