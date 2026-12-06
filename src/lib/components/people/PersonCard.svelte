<script module lang="ts">
	/** An account or site on a card: what it is called and how many posts answer it. */
	export interface CardMember {
		id: string;
		label: string;
		count?: number;
		href?: string;
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cleanMember } from '$lib/people';
	import Chip from '../ui/Chip.svelte';
	import Icon from '../ui/Icon.svelte';
	import TextField from '../ui/TextField.svelte';

	interface Props {
		/** The person's name. Supports bind:name. */
		name: string;
		members: CardMember[];
		/** Takes an account or site off the card. */
		onremove?: (id: string) => void;
		/** Adds one typed in: a handle, a domain or an address. Leave out for a card nothing is typed into. */
		onadd?: (member: string) => void;
		/** Accounts and sites offered as the field is typed in. */
		options?: CardMember[];
		/** A quiet word before the buttons, such as what a suggestion's members share. */
		note?: string;
		/** The card's buttons, at its end. */
		actions?: Snippet;
	}

	let { name = $bindable(), members, onremove, onadd, options = [], note = '', actions }: Props = $props();

	const uid = $props.id();
	let typed = $state('');
	let refused = $state(false);

	function add(event: SubmitEvent) {
		event.preventDefault();
		const member = cleanMember(typed);
		refused = !member && !!typed.trim();
		if (!member) return;
		typed = '';
		onadd?.(member);
	}
</script>

<!--
	One person: a name to type, and the accounts and sites that are theirs as chips, each taken off
	by pressing it. Used for a person already grouped and for a merge that is only suggested.
-->
<article class="person-card">
	<div class="head">
		<div class="name"><TextField label="Name" hideLabel bind:value={name} placeholder="Name" autocomplete="off" selectOnFocus /></div>
		{#if note}<span class="note">{note}</span>{/if}
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</div>
	<ul class="members" aria-label="Accounts and sites">
		{#each members as member (member.id)}
			<li>
				{#if onremove}
					<Chip variant="soft" size="sm" class="member" title="Remove {member.label}" aria-label="Remove {member.label}" onclick={() => onremove(member.id)}>
						<span class="label">{member.label}</span>
						{#if member.count}<span class="count">{member.count.toLocaleString('en-US')}</span>{/if}
						<Icon name="close" size={12} />
					</Chip>
				{:else}
					<Chip variant="soft" size="sm" class="member" href={member.href}>
						<span class="label">{member.label}</span>
						{#if member.count}<span class="count">{member.count.toLocaleString('en-US')}</span>{/if}
					</Chip>
				{/if}
			</li>
		{/each}
		{#if onadd}
			<li class="add">
				<form onsubmit={add}>
					<TextField label="Add an account or domain" hideLabel bind:value={typed} placeholder="Add an account or domain" autocomplete="off" autocapitalize="off" spellcheck="false" list="{uid}-options" enterkeyhint="done" aria-invalid={refused || undefined} oninput={() => (refused = false)} />
					<datalist id="{uid}-options">{#each options.slice(0, 300) as option (option.id)}<option value={option.label}></option>{/each}</datalist>
				</form>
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

	.count {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.add {
		flex: 1 1 14rem;
	}

	.add form {
		width: 100%;
	}
</style>
