<script module lang="ts">
	/** What was right-clicked in the homepage graph. */
	export type GraphMenuTarget =
		| { kind: 'url'; topic: string; url: string; title?: string; cited_text?: string | null; pinned: boolean; /** Set under its topic by the graph file itself, so there is nothing to pin. */ inFile?: boolean }
		| { kind: 'topic'; topic: string; /** Casey, in the middle: never renamed or removed. */ center?: boolean; /** A topic a search suggested under `parent`, which the graph file doesn't hold. */ suggestedUnder?: string }
		| { kind: 'edge'; source: string; target: string };

	export interface GraphMenuHandlers {
		onPin: (topic: string, url: string) => Promise<unknown> | unknown;
		onUnpin: (topic: string, url: string) => Promise<unknown> | unknown;
		onBlockUrl: (url: string) => Promise<unknown> | unknown;
		onBlockDomain: (url: string) => Promise<unknown> | unknown;
		/** Rejects with a message to show beside the field. */
		onAttach: (topic: string, url: string) => Promise<unknown>;
		/*
		 * Changes to the graph itself, each offered only when its handler is given. A handler that
		 * takes a name rejects with a message to show beside the field.
		 */
		onAddTopic?: (parent: string, name: string) => Promise<unknown> | unknown;
		onRename?: (topic: string, name: string) => Promise<unknown> | unknown;
		onRemoveTopic?: (topic: string) => unknown;
		/** Starts a connection from a topic: the page draws it to the next one pressed. */
		onConnect?: (topic: string) => unknown;
		onDisconnect?: (source: string, target: string) => unknown;
		/** Takes a link the graph file sets under a topic out of it. */
		onRemoveLink?: (topic: string, url: string) => unknown;
		/** Shows a link under another topic in place of this one. Rejects with a message to show beside the field. */
		onMoveLink?: (from: string, url: string, to: string) => Promise<unknown> | unknown;
		/** Joins a topic to another named in the field, as drawing a line between them would. Rejects with a message to show beside the field. */
		onConnectTo?: (topic: string, to: string) => Promise<unknown> | unknown;
		/** Shows a link under another topic as well. Rejects with a message to show beside the field. */
		onConnectLink?: (from: string, url: string, to: string) => Promise<unknown> | unknown;
		/** Nests a topic, with all that hangs off it, under another. Rejects with a message to show beside the field. */
		onMoveTopic?: (topic: string, to: string) => Promise<unknown> | unknown;
		/** Writes a suggested topic into the graph under the topic it was suggested for. */
		onKeepTopic?: (parent: string, name: string) => unknown;
		/** Stops a suggested topic from being drawn. */
		onHideTopic?: (name: string) => unknown;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import ContextMenu, { type ContextMenuItem, type ContextMenuPoint } from './ui/ContextMenu.svelte';
	import Popover from './ui/Popover.svelte';
	import TextField from './ui/TextField.svelte';
	import Button from './ui/Button.svelte';
	import Notice from './ui/Notice.svelte';
	import { domainOf, httpUrl } from '$lib/graph-curation';

	interface Props extends GraphMenuHandlers {
		/** Added to each confirmation, such as that a preview doesn't save changes. */
		note?: string;
		/** Every topic in the graph, offered as a link's new topic is typed. */
		topics?: string[];
	}

	let { onPin, onUnpin, onBlockUrl, onBlockDomain, onAttach, onAddTopic, onRename, onRemoveTopic, onConnect, onDisconnect, onRemoveLink, onMoveLink, onMoveTopic, onConnectTo, onConnectLink, onKeepTopic, onHideTopic, note, topics = [] }: Props = $props();

	let menu: ContextMenu;
	let target = $state<GraphMenuTarget | null>(null);
	let point = $state<ContextMenuPoint | null>(null);
	/** The one field a menu item asks for: a link's address, a new topic's name, or a topic's new name. */
	let form = $state<'link' | 'text' | 'rename' | 'move' | 'connect'>('link');
	/** The forms that ask for one of the graph's topics. */
	const picking = $derived(form === 'move' || form === 'connect');
	const uid = $props.id();
	// Only what fits the words so far is in the page.
	const offered = $derived.by(() => {
		const typed = formValue.trim().toLowerCase();
		const from = target && target.kind !== 'edge' ? target.topic : '';
		return topics.filter((topic) => topic !== from && topic.toLowerCase().includes(typed)).slice(0, 30);
	});
	let formOpen = $state(false);
	let formValue = $state('');
	let formError = $state('');
	let busy = $state(false);
	let status = $state<{ tone: 'info' | 'error'; text: string } | null>(null);
	let statusTimer: ReturnType<typeof setTimeout> | undefined;

	function say(tone: 'info' | 'error', text: string) {
		clearTimeout(statusTimer);
		status = { tone, text };
		statusTimer = setTimeout(() => (status = null), tone === 'error' ? 6000 : 3000);
	}

	async function run(done: string, action: () => unknown) {
		try {
			await action();
			say('info', note ? `${done} ${note}` : done);
		} catch (cause) {
			say('error', cause instanceof Error ? cause.message : 'That change wasn’t saved.');
		}
	}

	const items = $derived.by<ContextMenuItem[]>(() => {
		if (!target) return [];
		if (target.kind === 'edge') return onDisconnect ? [{ value: 'disconnect', label: 'Remove connection', icon: 'trash', destructive: true }] : [];
		if (target.kind === 'topic') {
			if (target.suggestedUnder) {
				const suggested: ContextMenuItem[] = [];
				if (onKeepTopic) suggested.push({ value: 'keep', label: 'Keep', icon: 'pin' });
				if (onHideTopic) suggested.push({ value: 'hide-topic', label: 'Remove', icon: 'trash', destructive: true });
				return suggested;
			}
			const topic: ContextMenuItem[] = [{ value: 'link', label: 'Add link…', icon: 'link' }];
			if (onAddTopic) topic.unshift({ value: 'text', label: 'Add text…', icon: 'type' });
			if (onConnect) topic.push({ value: 'connect', label: 'Connect', icon: 'line' });
			if (onConnectTo) topic.push({ value: 'connect-to', label: 'Connect to…', icon: 'line' });
			if (onMoveTopic && !target.center) topic.push({ value: 'move', label: 'Move to…', icon: 'arrow', group: 'topic' });
			if (onRename && !target.center) topic.push({ value: 'rename', label: 'Rename…', icon: 'pencil', group: 'topic' });
			if (onRemoveTopic && !target.center) topic.push({ value: 'remove', label: 'Remove', icon: 'trash', destructive: true, group: 'topic' });
			return topic;
		}
		const move: ContextMenuItem[] = onMoveLink ? [{ value: 'move', label: 'Move to…', icon: 'arrow' }] : [];
		if (onConnectLink) move.unshift({ value: 'connect-to', label: 'Connect to…', icon: 'line' });
		if (target.inFile) return [...move, ...(onRemoveLink ? [{ value: 'remove-link', label: 'Remove', icon: 'trash' as const, destructive: true }] : [])];
		const domain = domainOf(target.url) ?? target.url;
		return [
			target.pinned
				? { value: 'unpin', label: 'Stop always showing', hint: `Under ${target.topic}` }
				: { value: 'pin', label: 'Always show', hint: `Keep under ${target.topic}` },
			...move,
			{ value: 'block-url', label: 'Never show this link', destructive: true },
			{ value: 'block-domain', label: `Never show ${domain}`, hint: 'Hides every link from this site', destructive: true }
		];
	});

	const title = $derived(!target ? undefined : target.kind === 'url' ? domainOf(target.url) ?? target.url : target.kind === 'edge' ? `${target.source} – ${target.target}` : target.topic);

	/** Opens the menu for a node or a connection at a point in the viewport. */
	export function open(next: GraphMenuTarget, at: ContextMenuPoint) {
		target = next;
		point = at;
		formOpen = false;
		void tick().then(() => { if (items.length) menu.openAt(at); });
	}

	async function ask(next: typeof form, value = '') {
		form = next;
		formValue = value;
		formError = '';
		await tick();
		formOpen = true;
	}

	async function onAction(value: string) {
		const current = target;
		if (!current) return;
		if (current.kind === 'edge') {
			if (value === 'disconnect') onDisconnect?.(current.source, current.target);
			return;
		}
		if (current.kind === 'topic') {
			if (value === 'link' || value === 'text') return ask(value);
			if (value === 'move') return ask('move');
			if (value === 'rename') return ask('rename', current.topic);
			if (value === 'connect') return onConnect?.(current.topic);
			if (value === 'connect-to') return ask('connect');
			if (value === 'remove') return onRemoveTopic?.(current.topic);
			if (value === 'hide-topic') return onHideTopic?.(current.topic);
			if (value === 'keep' && current.suggestedUnder) return onKeepTopic?.(current.suggestedUnder, current.topic);
			return;
		}
		const domain = domainOf(current.url) ?? current.url;
		if (value === 'move') return ask('move');
		if (value === 'connect-to') return ask('connect');
		if (value === 'remove-link') return onRemoveLink?.(current.topic, current.url);
		if (value === 'pin') return run(`Always showing this link under ${current.topic}.`, () => onPin(current.topic, current.url));
		if (value === 'unpin') return run(`No longer always showing this link.`, () => onUnpin(current.topic, current.url));
		if (value === 'block-url') return run('This link won’t be shown again.', () => onBlockUrl(current.url));
		if (value === 'block-domain') return run(`Nothing from ${domain} will be shown again.`, () => onBlockDomain(current.url));
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!target || target.kind === 'edge' || busy) return;
		const raw = formValue.trim();
		if (picking) {
			const to = topics.find((topic) => topic === raw) ?? topics.find((topic) => topic.toLowerCase() === raw.toLowerCase());
			if (!to || to === target.topic) { formError = raw ? `There is no other topic named ${raw}.` : 'Enter a topic.'; return; }
			busy = true;
			formError = '';
			try {
				if (target.kind === 'url') await (form === 'connect' ? onConnectLink : onMoveLink)?.(target.topic, target.url, to);
				else await (form === 'connect' ? onConnectTo : onMoveTopic)?.(target.topic, to);
				formOpen = false;
			} catch (cause) {
				formError = cause instanceof Error ? cause.message : 'That change couldn’t be made.';
			} finally {
				busy = false;
			}
			return;
		}
		busy = true;
		formError = '';
		try {
			if (form === 'link') {
				const url = httpUrl(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
				if (!url) throw new Error('Enter a web address, like example.com/page.');
				await onAttach(target.topic, url);
			} else {
				if (!raw) throw new Error('Enter a name.');
				await (form === 'rename' ? onRename?.(target.topic, raw) : onAddTopic?.(target.topic, raw));
			}
			formOpen = false;
		} catch (cause) {
			formError = cause instanceof Error ? cause.message : 'That change couldn’t be made.';
		} finally {
			busy = false;
		}
	}
</script>

<ContextMenu bind:this={menu} {items} {title} {onAction} />

<Popover bind:open={formOpen} anchor={point} label={form === 'link' ? 'Add link' : form === 'rename' ? 'Rename' : form === 'move' ? 'Move to' : form === 'connect' ? 'Connect to' : 'Add text'} hideTitle={false} panelClass="graph-attach">
	<form onsubmit={submit} novalidate>
		{#if picking}
			<TextField label="Topic" hideLabel bind:value={formValue} placeholder="Topic" autocomplete="off" list="{uid}-topics" enterkeyhint="done" required />
			<datalist id="{uid}-topics">{#each offered as topic (topic)}<option value={topic}></option>{/each}</datalist>
		{:else if form === 'link'}
			<TextField label="Link" hideLabel bind:value={formValue} inputmode="url" placeholder="https://" autocomplete="off" required />
		{:else}
			<TextField label="Name" hideLabel bind:value={formValue} autocomplete="off" maxlength="200" selectOnFocus={form === 'rename'} required />
		{/if}
		{#if formError}<Notice tone="error">{formError}</Notice>{/if}
		<div class="graph-attach-actions">
			<Button variant="quiet" size="sm" onclick={() => (formOpen = false)}>Cancel</Button>
			<Button variant="primary" size="sm" type="submit" disabled={busy}>{form === 'link' ? (busy ? 'Fetching…' : 'Add') : form === 'rename' ? 'Rename' : form === 'move' ? 'Move' : form === 'connect' ? 'Connect' : 'Add'}</Button>
		</div>
	</form>
</Popover>

{#if status}
	<div class="graph-menu-status"><Notice tone={status.tone}>{status.text}</Notice></div>
{/if}

<style>
	.graph-menu-status {
		position: fixed;
		bottom: var(--space-4);
		left: 50%;
		z-index: 10;
		width: max-content;
		max-width: calc(100vw - 2 * var(--space-4));
		transform: translateX(-50%);
		box-shadow: 0 0.75rem 2rem rgb(0 0 0 / 0.3);
	}

	.graph-menu-status :global(.notice) {
		margin: 0;
		background: var(--bg-primary);
	}

	:global(.graph-attach) {
		width: min(22rem, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-2) var(--space-3);
	}

	form :global(.text-field) {
		margin-top: 0;
	}

	.graph-attach-actions {
		display: flex;
		justify-content: flex-end;
		gap: var(--space-2);
		margin-bottom: var(--space-1);
	}
</style>
