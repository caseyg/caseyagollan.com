<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '../ui/Button.svelte';
	import ThreadComposer from './ThreadComposer.svelte';
	import { copyMeasure, type CopyNetwork } from '$lib/social-copies';
	import { mentionQuery, type FollowedAccount, type SocialService } from '$lib/social-text';
	import { maxThreadPosts, splitIntoThread } from '$lib/social-thread';
	import follows from '$lib/data/social-follows.json';

	interface Props {
		/** The networks the copies go to. With none, nothing is drawn. */
		networks: CopyNetwork[];
		/** Each network's thread, one entry per post. */
		threads: Partial<Record<SocialService, string[]>>;
		/** One text for every network. Off, each network has its own. */
		linked: boolean;
		/** A network's form field; it repeats once per post. */
		names?: (service: SocialService) => string;
		/**
		 * The field a shared text is sent in. Without it, a shared text is sent once under
		 * every network's own field.
		 */
		sharedName?: string;
		/** Prefix of each textarea's id: `${id}-${service}-0`, … */
		id?: string;
		/** The post's whole text and its address, for threading it. */
		source?: { text: string; link?: string };
		/** Accounts offered while a mention is typed. */
		accounts?: FollowedAccount[];
		/** Things attached to one post of the first thread shown, such as its photos. */
		attachments?: Snippet<[number]>;
		/** Draws a frame around the copies, to set them apart from the post being written above. */
		framed?: boolean;
		/** Shows a button that takes the copies away, back to the post's own text. */
		onremove?: () => void;
	}

	let { networks, threads = $bindable(), linked = $bindable(), names = service => service, sharedName, id = 'draft', source, accounts = follows.accounts as FollowedAccount[], attachments: attached, framed = false, onremove }: Props = $props();

	// One shared thread while linked: the first network's, sent to every network.
	const shared = $derived(linked && networks.length > 1);
	const editors = $derived(shared ? [networks[0]] : networks);
	const reach = (service: SocialService) => shared ? networks : networks.filter(network => network.service === service);
	const measure = (service: SocialService) => copyMeasure(reach(service));
	const thread = (service: SocialService) => threads[service] ?? [''];
	const fieldName = (service: SocialService) => sharedName && (shared || (linked && networks.length === 1)) ? sharedName : names(service);

	function toggleLinked() {
		// Both ways, every network starts from the thread that was showing.
		const showing = [...thread(networks[0].service)];
		linked = !linked;
		for (const network of networks) threads[network.service] = [...showing];
	}

	// Splitting: long posts break where they are; a single post can become the whole text as a thread.
	const tooLong = (service: SocialService) => thread(service).some(text => !measure(service).fits(text));
	const canThreadAll = (service: SocialService) => thread(service).length === 1 && !!source?.text && !measure(service).fits([source.text, source.link].filter(Boolean).join('\n\n'));
	function split(service: SocialService) {
		const { fits } = measure(service);
		threads[service] = tooLong(service)
			? thread(service).flatMap(text => fits(text) ? [text] : splitIntoThread(text, fits)).slice(0, maxThreadPosts)
			: splitIntoThread(source?.text ?? '', fits, source?.link);
	}

	let active = $state<{ service: SocialService; index: number } | null>(null);
	let query = $state<ReturnType<typeof mentionQuery>>(null);
	let field: HTMLTextAreaElement | null = null;
	const suggestions = $derived(query && active ? accounts.filter(account => account.service === active!.service && `${account.handle} ${account.name}`.toLowerCase().includes(query!.query)).slice(0, 8) : []);
	function track(service: SocialService, index: number, event: Event) {
		if (event instanceof KeyboardEvent && event.key === 'Escape') { query = null; return; }
		field = event.currentTarget as HTMLTextAreaElement;
		active = { service, index }; query = mentionQuery(field.value, field.selectionStart);
	}
	function insert(account: FollowedAccount) {
		if (!query || !active || !field) return;
		const end = query.start + account.handle.length + 2;
		const posts = thread(active.service), text = posts[active.index];
		posts[active.index] = text.slice(0, query.start) + '@' + account.handle + ' ' + text.slice(query.end);
		threads[active.service] = posts;
		const target = field;
		query = null;
		setTimeout(() => { target.focus(); target.setSelectionRange(end, end); });
	}
</script>

<!--
	The social copies of a post, written by hand: one text shared by every network, or one each,
	a single post or a thread. Used by /new (behind the networks' Customize button) and the
	syndicate page.
-->
{#if networks.length}
<div class="copies" class:framed>
{#if shared && !sharedName}
	<!-- Every network submits its thread, even while one shared thread is shown. -->
	{#each networks.slice(1) as network (network.service)}
		{#each thread(networks[0].service) as text, index (index)}<input type="hidden" name={names(network.service)} value={text} />{/each}
	{/each}
{/if}
{#each editors as network, position (network.service)}
	{@const measured = measure(network.service)}
	{@const label = reach(network.service).map(item => item.name).join(' and ')}
	<div class="copy">
		{#if networks.length > 1 || onremove}
			<div class="head">
				<label for="{id}-{network.service}-0">{label}</label>
				{#if position === 0}
					<span class="tools">
						{#if networks.length > 1}<Button variant="icon" size="sm" icon="link" label={linked ? 'One text for both. Edit each separately' : 'Use one text for both'} pressed={linked} onclick={toggleLinked} />{/if}
						{#if onremove}<Button variant="icon" size="sm" icon="close" label="Remove the custom text" onclick={onremove} />{/if}
					</span>
				{/if}
			</div>
		{/if}
		<ThreadComposer bind:posts={() => thread(network.service), posts => { threads[network.service] = posts; }} name={fieldName(network.service)} id="{id}-{network.service}"
			label="{label} post text" limit={measured.limit} count={measured.count} max={maxThreadPosts} counts
			onsplit={tooLong(network.service) || canThreadAll(network.service) ? () => split(network.service) : undefined}
			oninput={(index, event) => track(network.service, index, event)}
			ontrack={(index, event) => track(network.service, index, event)}>
			{#snippet below(index)}
				{#if active?.service === network.service && active.index === index && query && suggestions.length}
					<div class="mentions" role="group" aria-label="Mention suggestions">
						{#each suggestions as account (account.handle)}<Button variant="quiet" size="sm" onclick={() => insert(account)}>{account.name} <span class="handle">@{account.handle}</span></Button>{/each}
					</div>
				{/if}
			{/snippet}
			{#snippet attachments(index)}{#if position === 0}{@render attached?.(index)}{/if}{/snippet}
		</ThreadComposer>
	</div>
{/each}
</div>
{/if}

<style>
	.copies { display: flex; flex-direction: column; gap: var(--space-3); }
	.framed { padding: var(--space-3); border: 1px solid var(--border); border-radius: var(--radius-sm); }
	.copy { display: flex; flex-direction: column; gap: var(--space-1); }
	.head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-2); min-height: 1.75rem; color: var(--text-muted); font-size: var(--fs-xs); letter-spacing: var(--tracking-wide); text-transform: uppercase; }
	.tools { display: flex; align-items: center; gap: var(--space-1); }
	.mentions { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.handle { color: var(--text-muted); }
</style>
