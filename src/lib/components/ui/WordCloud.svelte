<script lang="ts">
	interface Word {
		text: string;
		count: number;
		/** Where pressing the word goes, such as a search for it. */
		href?: string;
	}

	interface Props {
		/** Names the cloud for assistive technology. */
		label: string;
		/** Most used first. */
		words: Word[];
		/** Takes a plain press on a word that has an `href`, in place of following it. */
		onpick?: (text: string) => void;
	}

	let { label, words, onpick }: Props = $props();

	function press(event: MouseEvent, text: string) {
		if (!onpick || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onpick(text);
	}

	const most = $derived(Math.max(1, ...words.map((word) => word.count)));
	const least = $derived(Math.min(most, ...words.map((word) => word.count)));
	/** Size from 1 to 3 times the smallest, by the square root of how often. */
	const size = (count: number) => (most === least ? 1.6 : 1 + (2 * (Math.sqrt(count) - Math.sqrt(least))) / (Math.sqrt(most) - Math.sqrt(least)));
	/** The most used in the middle, the rest taking turns either side of it. */
	const placed = $derived.by(() => {
		const out: Word[] = [];
		words.forEach((word, index) => (index % 2 ? out.unshift(word) : out.push(word)));
		return out;
	});
</script>

<!-- Words drawn as large as they were used, the most used in the middle and the rest either side of it. Each says its count on hover and to assistive technology. -->
<ul class="word-cloud" aria-label={label}>
	{#each placed as word (word.text)}
		<li style:--size={size(word.count)} title="{word.text}: {word.count.toLocaleString('en-US')}" class:strong={size(word.count) > 2}>
			{#if word.href}<a href={word.href} onclick={(event) => press(event, word.text)}>{word.text}</a>{:else}{word.text}{/if}<span class="visually-hidden">, {word.count.toLocaleString('en-US')}</span>
		</li>
	{/each}
</ul>

<style>
	.word-cloud {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: center;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		color: var(--text-secondary);
		line-height: 1.1;
	}

	li {
		font-size: calc(var(--fs-xs) * var(--size));
	}

	li.strong {
		color: var(--text-primary);
		font-weight: var(--fw-medium);
	}

	a {
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}
</style>
