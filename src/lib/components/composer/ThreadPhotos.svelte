<script lang="ts">
	import Button from '../ui/Button.svelte';
	import Popover from '../ui/Popover.svelte';
	import TextField from '../ui/TextField.svelte';
	import { altLength } from '$lib/social-text';

	interface Photo { url: string; alt: string }
	interface Props {
		/** The photos on one post of a thread, in order. With none, nothing is drawn. */
		photos: Photo[];
		/** Names the post in the buttons' labels: "post 2", "the Bluesky post". */
		place?: string;
		/** Called with a photo's new alt text as it is typed. Left out, the alt text can't be edited. */
		onalt?: (url: string, alt: string) => void;
		/** Called to take a photo off this post. */
		onremove?: (url: string) => void;
		/** The longest alt text allowed; its count shows once the text is close. */
		altLimit?: number;
		/** Makes each photo draggable, carrying its address as this drag data type, to drop on another post. */
		dragType?: string;
	}

	let { photos, place = 'this post', onalt, onremove, altLimit, dragType }: Props = $props();

	let dragging = $state<string | null>(null);
	function dragstart(photo: Photo, event: DragEvent) {
		if (!dragType || !event.dataTransfer) return;
		event.dataTransfer.setData(dragType, photo.url);
		event.dataTransfer.effectAllowed = 'move';
		dragging = photo.url;
	}
</script>

<!--
	The photos on one post of a thread, small: each can be dragged to another post, taken off,
	and described. The badge reads ALT once a photo has alt text, +ALT while it has none, as the
	networks' own composers mark it, and opens the photo larger with its alt text.
-->
{#if photos.length}
	<ul class="thread-photos" aria-label="Photos on {place}">
		{#each photos as photo (photo.url)}
			{@const count = altLength(photo.alt)}
			<li class="photo" class:dragging={dragging === photo.url} draggable={dragType ? 'true' : undefined}
				ondragstart={(event) => dragstart(photo, event)} ondragend={() => (dragging = null)}>
				<img src={photo.url} alt={photo.alt} draggable="false" loading="lazy" />
				<div class="alt">
					<Popover label="Alt text" triggerClass="thread-photo-alt {photo.alt.trim() ? '' : 'missing'}" panelClass="thread-photo-panel">
						{#snippet trigger()}{photo.alt.trim() ? 'ALT' : '+ALT'}{/snippet}
						<img class="large" src={photo.url} alt="" />
						<TextField label="Alt text" hideLabel multiline rows={3} placeholder="Alt text" value={photo.alt} readonly={!onalt}
							oninput={(event: Event) => onalt?.(photo.url, (event.currentTarget as HTMLTextAreaElement).value)} />
						{#if altLimit && count > altLimit * 0.8}<span class="count" class:over={count > altLimit}>{count}/{altLimit}</span>{/if}
					</Popover>
				</div>
				{#if onremove}<div class="remove"><Button variant="icon" size="sm" icon="close" label="Take this photo off {place}" onclick={() => onremove(photo.url)} /></div>{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.thread-photos { display: flex; flex-wrap: wrap; gap: var(--space-2); margin: var(--space-2) 0; padding: 0; list-style: none; }
	.photo { position: relative; height: 6rem; border-radius: var(--radius-sm); overflow: hidden; background: var(--surface-1); transition: opacity var(--duration) var(--ease); }
	.photo[draggable='true'] { cursor: grab; }
	.photo.dragging { opacity: 0.4; }
	.photo > img { display: block; height: 100%; width: auto; min-width: 4rem; max-width: 12rem; object-fit: cover; }
	.alt { position: absolute; left: var(--space-1); bottom: var(--space-1); }
	.remove { position: absolute; top: var(--space-1); right: var(--space-1); border-radius: var(--radius-full); background: var(--bg-primary); }
	.thread-photos :global(.thread-photo-alt) { padding: 0 var(--space-1); border-radius: var(--radius-sm); background: var(--bg-primary); color: var(--text-primary); font-size: var(--fs-xs); font-weight: var(--fw-semibold); letter-spacing: var(--tracking-wide); line-height: var(--lh-normal); }
	.thread-photos :global(.thread-photo-alt.missing) { color: var(--text-muted); }
	:global(.thread-photo-panel) { display: flex; flex-direction: column; gap: var(--space-2); width: min(22rem, 90vw); padding: var(--space-2); }
	:global(.thread-photo-panel) .large { display: block; max-width: 100%; max-height: 14rem; margin: 0 auto; border-radius: var(--radius-sm); object-fit: contain; }
	:global(.thread-photo-panel) .count { align-self: flex-end; color: var(--text-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	:global(.thread-photo-panel) .count.over { color: var(--text-primary); text-decoration: underline wavy; font-weight: var(--fw-semibold); }
</style>
