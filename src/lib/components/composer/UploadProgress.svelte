<script lang="ts">
	import { Button, ProgressBar, Row, RowList } from '$lib/components/ui';
	import { fileSize } from '$lib/media-limits';
	import type { Sending } from '$lib/media-pieces';

	interface Props {
		/** The large uploads under way (`Uploads`). */
		uploads: Sending[];
	}
	let { uploads }: Props = $props();
</script>

<!-- Leaving the page would lose the upload, so the browser asks first. -->
<svelte:window onbeforeunload={event => { if (uploads.length) event.preventDefault(); }} />

<!-- Each large video on its way to the site: how much has arrived, and a way to stop it. -->
{#if uploads.length}
	<RowList label="Uploads">
		{#each uploads as one (one.id)}
			<Row title={one.name} detail={one.waiting ? 'Reconnecting' : `${fileSize(one.sent)} of ${fileSize(one.size)}`}>
				{#snippet action()}<Button variant="quiet" onclick={one.stop}>Stop</Button>{/snippet}
				{#snippet below()}<ProgressBar label="Uploading {one.name}" value={one.sent / one.size} waiting={one.waiting} />{/snippet}
			</Row>
		{/each}
	</RowList>
{/if}
