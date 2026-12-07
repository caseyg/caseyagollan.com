<script lang="ts">
	import Icon from '../ui/Icon.svelte';
	import Popover from '../ui/Popover.svelte';

	interface Choice {
		url: string;
		alt: string;
		/** On the post this picker belongs to. */
		here?: boolean;
		/** On another post of the same thread: that post's number, counted from 1. */
		elsewhere?: number;
		/** Can't be added here, as when the post already holds as many photos as it can. */
		disabled?: boolean;
	}
	interface Props {
		/** Every photo of the post, as it stands for the thread post this picker belongs to. */
		photos: Choice[];
		/** Names the post in the button's label: "post 2", "the Bluesky post". */
		place?: string;
		/** Called with a photo pressed: to put it on this post, or to take it off when it is here. */
		ontoggle: (url: string, here: boolean) => void;
		/** Given, the picker also takes pictures from the device, which are called with here. */
		onfiles?: (files: File[]) => void;
		open?: boolean;
	}

	let { photos, place = 'this post', ontoggle, onfiles, open = $bindable(false) }: Props = $props();
	let input = $state<HTMLInputElement>();
	function chosen(event: Event) {
		const field = event.currentTarget as HTMLInputElement;
		const files = Array.from(field.files ?? []).filter(file => file.type.startsWith('image/'));
		field.value = '';
		if (files.length) { open = false; onfiles?.(files); }
	}
</script>

<!--
	The image button of one post in a thread: it opens the post's photos, and pressing one puts it on
	this post or takes it off. A photo on another post of the thread shows that post's number and
	moves here when pressed. The way to place photos without dragging, as on a phone.
-->
<Popover label="Photos for {place}" bind:open triggerClass="photo-picker-trigger" panelClass="photo-picker-panel">
	{#snippet trigger()}<Icon name="image" size={16} />{/snippet}
	<ul class="choices">
		{#each photos as photo (photo.url)}
			<li>
				<button type="button" class="choice" aria-pressed={!!photo.here} disabled={photo.disabled && !photo.here}
					aria-label="{photo.alt || 'Photo'}{photo.elsewhere ? `, on post ${photo.elsewhere}` : ''}" onclick={() => ontoggle(photo.url, !!photo.here)}>
					<img src={photo.url} alt="" loading="lazy" />
					{#if photo.here}<span class="mark"><Icon name="check" size={14} /></span>
					{:else if photo.elsewhere}<span class="mark number">{photo.elsewhere}</span>{/if}
				</button>
			</li>
		{/each}
		{#if onfiles}
			<li>
				<button type="button" class="choice add" aria-label="Add a picture to {place}" onclick={() => input?.click()}><Icon name="plus" size={20} /></button>
				<input bind:this={input} type="file" accept="image/*" multiple hidden onchange={chosen} />
			</li>
		{/if}
	</ul>
</Popover>

<style>
	:global(.photo-picker-trigger) { padding: var(--space-1); }
	:global(.photo-picker-panel) { padding: var(--space-2); }
	.choices { display: grid; grid-template-columns: repeat(auto-fill, 4.5rem); gap: var(--space-2); width: min(calc(4.5rem * 4 + var(--space-2) * 3), 80vw); margin: 0; padding: 0; list-style: none; }
	.choice { position: relative; display: block; width: 4.5rem; height: 4.5rem; padding: 0; border: 0; border-radius: var(--radius-sm); overflow: hidden; background: var(--surface-1); cursor: pointer; outline: 2px solid transparent; outline-offset: 1px; }
	.choice[aria-pressed='true'] { outline-color: var(--text-primary); }
	.choice:focus-visible { outline-color: var(--border-strong); }
	.choice:disabled { opacity: 0.35; cursor: default; }
	.add { display: grid; place-items: center; color: var(--text-muted); border: 1px dashed var(--border); }
	.choice img { display: block; width: 100%; height: 100%; object-fit: cover; }
	.mark { position: absolute; top: var(--space-1); right: var(--space-1); display: grid; place-items: center; min-width: 1.25rem; height: 1.25rem; border-radius: var(--radius-full); background: var(--bg-primary); color: var(--text-primary); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; line-height: 1; }
	.number { color: var(--text-muted); }
</style>
