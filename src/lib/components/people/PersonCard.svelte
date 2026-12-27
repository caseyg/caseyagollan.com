<script module lang="ts">
	import type { Change } from '$lib/people';

	/** An account or site on a card: what it is called and how many posts answer it. */
	export interface CardMember {
		id: string;
		label: string;
		count?: number;
		href?: string;
		/** What accepting the card does to it; nothing for one that stays as it is. */
		change?: Change;
		/** Can't be taken off, even where others can. */
		fixed?: boolean;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Identity } from '$lib/people';
	import Chip from '../ui/Chip.svelte';
	import Icon from '../ui/Icon.svelte';
	import TextField from '../ui/TextField.svelte';
	import MemberField from './MemberField.svelte';

	interface Props {
		/** The person's name. Supports bind:name. */
		name: string;
		members: CardMember[];
		/** The name the person has now, when the card would change it. */
		was?: string;
		/** What accepting the card does to the name. */
		nameChange?: 'added' | 'changed';
		/** Takes an account or site off the card, or puts back one marked removed. */
		onremove?: (id: string) => void;
		/** Adds one typed in: a handle, a domain or an address. Leave out for a card nothing is typed into. */
		onadd?: (member: string) => boolean | void;
		/** Accounts and sites offered as the field is typed in. */
		options?: Identity[];
		/** A quiet word before the buttons, such as what a suggestion's members share. */
		note?: string;
		/** The card's buttons, at its end. */
		actions?: Snippet;
	}

	let { name = $bindable(), was, nameChange, members, onremove, onadd, options = [], note = '', actions }: Props = $props();
</script>

<!--
	One person: a name to type, and the accounts and sites that are theirs as chips, each taken off
	by pressing it. Used for a person already grouped and for a suggestion, where it reads as a diff:
	what accepting adds is green, what it changes yellow, what it removes red, and what stays is plain.
-->
<article class="person-card">
	<div class="head">
		<div class="name"><TextField label="Name" hideLabel bind:value={name} placeholder="Name" autocomplete="off" selectOnFocus change={nameChange} /></div>
		{#if was}<del class="was">{was}</del>{/if}
		{#if note}<span class="note">{note}</span>{/if}
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</div>
	<ul class="members" aria-label="Accounts and sites">
		{#each members as member (member.id)}
			<li>
				{#if onremove && !member.fixed}
					{@const does = member.change === 'removed' ? `Keep ${member.label}` : member.change === 'added' ? `Don’t add ${member.label}` : `Remove ${member.label}`}
					<Chip variant="soft" size="sm" class="member" change={member.change} title={does} aria-label={does} onclick={() => onremove(member.id)}>
						<span class="label">{member.label}</span>
						{#if member.count}<span class="count">{member.count.toLocaleString('en-US')}</span>{/if}
						<Icon name={member.change === 'removed' ? 'undo' : 'close'} size={12} />
					</Chip>
				{:else}
					<Chip variant="soft" size="sm" class="member" change={member.change} href={member.href}>
						<span class="label">{member.label}</span>
						{#if member.count}<span class="count">{member.count.toLocaleString('en-US')}</span>{/if}
					</Chip>
				{/if}
			</li>
		{/each}
		{#if onadd}
			<li class="add"><MemberField label="Add a handle or URL" {onadd} known={options} />
			</li>
		{/if}
	</ul>
</article>

<style>
	.person-card {
		display: grid;
		gap: var(--space-2);
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		font-size: var(--fs-sm);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
	}

	.name {
		flex: 1 1 12rem;
		min-width: 0;
	}

	.was {
		overflow-wrap: anywhere;
		padding: var(--space-1) var(--space-2);
		border-radius: var(--radius-sm);
		background: var(--diff-removed);
	}

	.note {
		color: var(--text-muted);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-inline-start: auto;
	}

	.members {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.members li {
		display: flex;
		min-width: 0;
	}

	.members :global(.member) {
		box-sizing: border-box;
		max-width: 100%;
	}

	.label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* On a diff's colours the muted ink is too faint. */
	.members :global(:is(.chip--added, .chip--removed) .count) {
		color: var(--text-secondary);
	}

	.count {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.add {
		flex: 1 1 14rem;
	}
</style>
