<script lang="ts">
	import { tick } from 'svelte';
	import { Button } from './ui';
	import PostMeta from './posts/PostMeta.svelte';
	import { bestHref, firstPassages, searchPassages, type FoundPage } from '$lib/search-passages';
	import { plainExcerpt } from '$lib/pagefind';

	interface Props {
		/** A page as Pagefind found it. */
		page: FoundPage;
		/** Start with every passage showing. */
		unfolded?: boolean;
		/** Told when the rest of the passages are asked for. */
		onunfold?: () => void;
	}

	let { page, unfolded = false, onunfold }: Props = $props();

	const meta = $derived(page.meta);
	const passages = $derived(searchPassages(page));
	const first = $derived(firstPassages(passages));
	// svelte-ignore state_referenced_locally
	let all = $state(unfolded);
	const shown = $derived(all ? passages : first);
	const external = $derived(/^https?:/.test(page.url));

	/** A picture's address may be written from its page. */
	const image = $derived.by(() => {
		if (!meta.image) return undefined;
		try {
			const address = new URL(meta.image, new URL(page.url, location.href));
			return /^https?:$/.test(address.protocol) ? address.href : undefined;
		} catch {
			return undefined;
		}
	});

	let broken = $state(false);

	let list = $state<HTMLElement>();
	/** The button goes once pressed, so the keyboard moves to the first passage it brought. */
	async function showAll() {
		const next = passages.findIndex((passage) => !first.includes(passage));
		all = true;
		onunfold?.();
		await tick();
		list?.querySelectorAll<HTMLElement>('.passage')[next]?.focus({ preventScroll: true });
	}
</script>

<!--
	One page that search found: what it is, and every place in it that matched, each a link that opens
	the page at those words, marked; the title opens it at the best of them. A page with many shows its best few, and the rest when asked. With no
	words searched for, only filters, it shows how the page begins.
-->
<div class="result">
	{#if image && !broken}<img class="thumbnail" src={image} alt={meta.image_alt ?? ''} loading="lazy" decoding="async" onerror={() => (broken = true)} />{/if}
	<div class="text">
		<div class="meta"><PostMeta type={meta.type ?? ''} date={meta.date ?? ''} year={meta.year ?? ''} permalink={page.url} showInteractions={false} /></div>
		<a class="title" class:external href={bestHref(page, passages)} data-sveltekit-reload>{meta.title}</a>
		{#if meta.author}<div class="author">{meta.author}</div>{/if}
		{#if passages.length}
			<ul bind:this={list}>
				{#each shown as passage (passage)}
					<li>
						<a class="passage" href={passage.href} data-sveltekit-reload>
							{#if passage.section}<span class="section">{passage.section}</span>{/if}
							<span class="words">{#if passage.cutBefore}…{/if}{#each passage.parts as part, i (i)}{#if part.match}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}{#if passage.cutAfter}…{/if}</span>
						</a>
					</li>
				{/each}
			</ul>
			{#if shown.length < passages.length}
				<div class="more"><Button variant="quiet" size="sm" onclick={showAll}>{passages.length - shown.length} more</Button></div>
			{/if}
		{:else if page.excerpt}
			<p>{plainExcerpt(page.excerpt)}</p>
		{/if}
	</div>
</div>

<style>
	.result { display: flex; gap: 20px; align-items: flex-start; padding: var(--space-5) 0; border-top: 1px solid var(--border-subtle); color: var(--text-primary); overflow-wrap: break-word; }
	.text { flex: 1; min-width: 0; }
	.thumbnail { width: 88px; max-height: 120px; object-fit: contain; object-position: top; flex-shrink: 0; border-radius: var(--radius-sm); }
	.meta { margin-bottom: var(--space-1); }
	.title { display: block; color: var(--text-primary); font-size: var(--fs-lg); font-weight: var(--fw-semibold); line-height: var(--lh-snug); text-decoration: none; }
	/* Are.na's pages are on another site. */
	.title.external::after { content: ' ↗'; color: var(--text-secondary); font-weight: var(--fw-regular); }
	.title:hover { text-decoration: underline; text-underline-offset: .15em; }
	.author { margin-top: var(--space-2); color: var(--text-muted); font-size: var(--fs-xs); line-height: 1.5; overflow-wrap: anywhere; }
	ul { display: flex; flex-direction: column; gap: var(--space-1); margin: var(--space-2) 0 0; padding: 0; list-style: none; }
	/* Its words line up with the title; the ground it gets under the pointer reaches past them. */
	.passage { display: block; margin-inline: calc(-1 * var(--space-2)); padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: var(--text-secondary); font-size: var(--fs-base); line-height: var(--lh-relaxed, 1.6); text-decoration: none; }
	.passage:hover, .passage:focus-visible { background: var(--surface-2); }
	.passage:focus-visible { outline: var(--focus-ring); outline-offset: -2px; }
	.section { display: block; color: var(--text-primary); font-size: var(--fs-sm); font-weight: var(--fw-medium); line-height: var(--lh-snug); }
	mark { background: transparent; color: var(--text-primary); font-weight: var(--fw-semibold); text-decoration: underline; text-underline-offset: .15em; text-decoration-color: rgb(255 255 255 / 45%); }
	/* The button's label lines up with the passages. */
	.more { margin: var(--space-1) calc(-1 * var(--space-3)); }
	p { margin: var(--space-2) 0 0; color: var(--text-secondary); font-size: var(--fs-base); line-height: var(--lh-relaxed, 1.6); }
	@media (max-width: 640px) {
		.result { gap: 14px; padding: var(--space-4) 0; }
		.thumbnail { width: 60px; max-height: 84px; }
	}
</style>
