<script lang="ts">
	import { visitLabel, type ChatVisit } from '$lib/chat';
	import { Chip, Icon } from '$lib/components/ui';

	interface Props {
		/** The pages and tables the chat has been to, most recent first. */
		visits: ChatVisit[];
		/** Follows a link in place of the browser, so the chat can come along beside the page. */
		onopen?: (visit: ChatVisit) => void;
	}

	let { visits, onopen }: Props = $props();

	function open(event: MouseEvent, visit: ChatVisit) {
		if (!onopen || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
		event.preventDefault();
		onopen(visit);
	}
</script>

<!-- Where a chat has been: the pages it was written from and the tables it changed, each a link back there. -->
{#if visits.length}
	<nav class="chat-visits" aria-label="Pages in this chat">
		<ul>
			{#each visits as visit (visit.path)}
				<li>
					<Chip variant="soft" size="sm" href={visit.path} title={visit.table && visit.edited ? `${visitLabel(visit)}, changed in this chat` : visitLabel(visit)} onclick={(event: MouseEvent) => open(event, visit)}>
						<Icon name={visit.table ? 'layout' : 'drafts'} size={14} /><span class="name">{visitLabel(visit)}</span>
					</Chip>
				</li>
			{/each}
		</ul>
	</nav>
{/if}

<style>
	ul {
		display: flex;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		overflow-x: auto;
		list-style: none;
		scrollbar-width: none;
	}

	li {
		flex-shrink: 0;
		max-width: 16rem;
	}

	li :global(.chip) {
		max-width: 100%;
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
