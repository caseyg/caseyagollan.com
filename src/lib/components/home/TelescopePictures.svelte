<script lang="ts">
	import { groupPictures, type TelescopePicture } from '$lib/telescope';
	import { Button, ConfirmDialog, Heading } from '$lib/components/ui';

	interface Props {
		/** Every picture added through the editor. */
		pictures: TelescopePicture[];
		/** The text, to tell which of them it shows. */
		source: string;
		/** Deletes one for good. Throw to say why it couldn't be. */
		ondelete: (picture: TelescopePicture) => unknown;
		/** Puts one that isn't in the text into it. */
		onadd?: (picture: TelescopePicture) => void;
	}

	let { pictures, source, ondelete, onadd }: Props = $props();

	const groups = $derived(groupPictures(pictures, source));
	let asking = $state<TelescopePicture | null>(null);
	let open = $state(false);
	let failure = $state('');

	function ask(picture: TelescopePicture) {
		asking = picture;
		failure = '';
		open = true;
	}

	async function agree() {
		if (!asking) return;
		failure = '';
		try {
			await ondelete(asking);
			open = false;
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The picture wasn’t deleted.';
		}
	}
</script>

<!--
	The pictures added through the homepage text's editor, those the text doesn't show first, since
	they are the ones to clear out. Each can be deleted from the files bucket, after a question;
	one not in the text goes into it when pressed. With no pictures there is nothing here.
-->
{#snippet group(title: string, list: TelescopePicture[], used: boolean)}
	{#if list.length}
		<section class="group">
			<Heading level={3} size="subtitle">{title} <span class="count">{list.length}</span></Heading>
			<ul>
				{#each list as picture (picture.url)}
					<li>
						{#if onadd && !used}
							<button type="button" class="thumb" aria-label="Add {picture.name} to the text" onclick={() => onadd(picture)}><img src={picture.url} alt="" loading="lazy" decoding="async" /></button>
						{:else}
							<span class="thumb"><img src={picture.url} alt={picture.name} loading="lazy" decoding="async" /></span>
						{/if}
						<span class="delete"><Button variant="icon" size="sm" icon="trash" label="Delete {picture.name}" onclick={() => ask(picture)} /></span>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
{/snippet}

{#if pictures.length}
	<div class="telescope-pictures">
		{@render group('Not in use', groups.unused, false)}
		{@render group('In the text', groups.used, true)}
	</div>
	<ConfirmDialog bind:open title="Delete this picture?" confirm="Delete" onconfirm={agree} error={failure}>
		{asking?.name} is removed from your files for good{asking && groups.used.includes(asking) ? ', and the text will show nothing in its place' : ''}.
	</ConfirmDialog>
{/if}

<style>
	.telescope-pictures {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		margin-top: var(--space-6);
		padding-top: var(--space-5);
		border-top: 1px solid var(--border);
	}

	.count {
		margin-inline-start: var(--space-1);
		color: var(--text-muted);
		font-weight: var(--fw-regular);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr));
		gap: var(--space-3);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		position: relative;
	}

	.thumb {
		display: block;
		width: 100%;
		aspect-ratio: 1;
		padding: 0;
		overflow: hidden;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		font: inherit;
	}

	button.thumb {
		cursor: copy;
	}

	button.thumb:hover {
		border-color: var(--text-primary);
	}

	.thumb img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* Over the picture's corner, on the ground colour so it reads on any picture. */
	.delete {
		position: absolute;
		top: var(--space-1);
		right: var(--space-1);
		display: inline-flex;
		border-radius: var(--radius-full);
		background: var(--bg-primary);
	}
</style>
