<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Heading, Notice, SearchPick, type SearchPickItem } from '$lib/components/ui';
	import MiniPost from '$lib/components/ui/MiniPost.svelte';
	import type { PinnedPost } from '$lib/composer-pins';

	interface Props {
		/** The posts pinned, in order. */
		pins: PinnedPost[];
		/** Reads every post that could be pinned, newest first, the first time the field opens. */
		find: () => Promise<SearchPickItem[]>;
		/** Pins a post by its address, or takes it off. */
		onpin?: (href: string) => void;
		onunpin?: (href: string) => void;
		/** Nothing can be changed yet, as while the pins are being read. */
		disabled?: boolean;
		error?: string;
	}

	let { pins, find, onpin, onunpin, disabled = false, error }: Props = $props();

	const id = $props.id();
	let adding = $state(false);
	let posts = $state<SearchPickItem[]>([]);
	let failed = $state(false);
	const choices = $derived(posts.filter((post) => !pins.some((pin) => pin.href === post.value)));

	async function toggle() {
		adding = !adding;
		if (!adding) return;
		if (!posts.length) void find().then((found) => { posts = found; failed = false; }, () => { failed = true; });
		await tick();
		document.getElementById(`${id}-find`)?.focus();
	}
</script>

<!-- Posts kept beside the writing to look at, such as an example to follow: each a preview that opens its page in a new tab. -->
<section class="pinned" aria-labelledby="{id}-title">
	<div class="head">
		<Heading size="label" id="{id}-title">Pinned</Heading>
		<Button variant="icon" size="sm" icon={adding ? 'close' : 'plus'} label={adding ? 'Close' : 'Pin a post'} {disabled} onclick={toggle} />
	</div>
	{#if adding}
		<SearchPick id="{id}-find" label="Pin a post" items={choices} idle={choices.slice(0, 8)} onpick={(href) => { adding = false; onpin?.(href); }} />
		{#if failed}<Notice tone="error">The posts could not be loaded.</Notice>{/if}
	{/if}
	{#if error}<Notice tone="error">{error}</Notice>{/if}
	{#each pins as pin (pin.href)}
		<MiniPost fill title={pin.title} text={pin.text} href={pin.href} photos={pin.photos} onremove={onunpin && !disabled ? () => onunpin(pin.href) : undefined} removeLabel="Unpin" />
	{/each}
</section>

<style>
	.pinned {
		display: grid;
		gap: var(--space-2);
	}

	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
</style>
