<script lang="ts">
	import { tick } from 'svelte';
	import { Avatar, Button, Chip, Heading, Notice } from '$lib/components/ui';
	import ContextMenu, { type ContextMenuItem } from '$lib/components/ui/ContextMenu.svelte';
	import { authorKey, authorLabel, byPerson, emptyModeration, groupMentions, markThread, reactedPost, replyKey, threadShape, type MentionModeration, type ModerationAction, type ReplyNode, type ThreadPost } from '$lib/webmentions';
	import type { MentionsMode, ShownMention } from '$lib/webmentions-client';
	import { SITE_IDENTITY } from '$lib/identity';

	interface Props {
		mentions: ShownMention[];
		/** The owner and the preview demo can hide mentions; visitors only read. */
		mode?: MentionsMode;
		/** What the owner has hidden, to word the menu: a hidden person versus one mention. */
		moderation?: MentionModeration;
		/** Starts with hidden mentions and their menus showing, as after pressing Moderate. */
		moderating?: boolean;
		loading?: boolean;
		/**
		 * The post's own social copies, each network's thread in order. Casey's later thread posts
		 * among the mentions show as that thread, numbered, with the replies to each under it.
		 */
		syndication?: string[];
		/** Shows every post of the thread; otherwise those between the first and last that nobody answered are folded away. */
		threadOpen?: boolean;
		/** Rejects with a message to show. */
		onModerate?: (change: ModerationAction) => Promise<unknown> | unknown;
	}

	let { mentions, mode = 'visitor', moderation = emptyModeration(), moderating = $bindable(false), loading = false, syndication = [], threadOpen = false, onModerate }: Props = $props();

	const canModerate = $derived(mode !== 'visitor');
	const showing = $derived(canModerate && moderating ? mentions : mentions.filter((mention) => !mention.hidden));
	const groups = $derived(groupMentions(markThread(showing, syndication)));
	const shape = $derived(threadShape(groups.thread, groups.replies, syndication));
	const thread = $derived(shape.replies);
	const size = (nodes: ReplyNode<ShownMention>[]): number => nodes.reduce((sum, node) => sum + 1 + size(node.replies), 0);
	const replyCount = $derived(size(thread) + groups.links.length);

	type ThreadRow = { post: ThreadPost<ShownMention> } | { folded: ThreadPost<ShownMention>[] };
	/**
	 * The thread as shown: every post when open; otherwise its first and last posts and any that
	 * were answered, with each run between them folded into one dotted row.
	 */
	function threadRows(posts: ThreadPost<ShownMention>[], open: boolean): ThreadRow[] {
		const rows: ThreadRow[] = [];
		posts.forEach((post, i) => {
			const last = rows.at(-1);
			if (open || answered(post) || i === 0 || i === posts.length - 1) rows.push({ post });
			else if (last && 'folded' in last) last.folded.push(post);
			else rows.push({ folded: [post] });
		});
		// A fold hiding a single post saves nothing.
		return rows.flatMap((row) => ('folded' in row && row.folded.length === 1 ? [{ post: row.folded[0] }] : [row]));
	}
	/** A thread post's own favorites and reposts, from either network's copy of it. */
	function reactions(post: ThreadPost<ShownMention>) {
		const keys = new Set(post.copies.map((copy) => replyKey(copy.url)));
		const on = (mention: ShownMention) => keys.has(reactedPost(mention));
		return { likes: groups.likes.filter(on), reposts: groups.reposts.filter(on) };
	}
	/** Posts anyone replied to, favorited or reposted stay in view when the thread is folded. */
	const answered = (post: ThreadPost<ShownMention>) => {
		const { likes, reposts } = reactions(post);
		return post.replies.length > 0 || likes.length > 0 || reposts.length > 0;
	};
	/** Each network's thread opens and folds on its own. */
	let opened = $state<Record<string, boolean>>({});
	const isOpen = (network = 'both') => opened[network] ?? threadOpen;
	const foldable = (posts: ThreadPost<ShownMention>[]) => threadRows(posts, false).some((row) => 'folded' in row);
	const hiddenCount = $derived(mentions.filter((mention) => mention.hidden).length);
	const any = $derived(showing.length > 0);

	let menu: ContextMenu | undefined = $state();
	let target = $state<ShownMention | null>(null);
	let status = $state<{ tone: 'info' | 'error'; text: string } | null>(null);
	let statusTimer: ReturnType<typeof setTimeout> | undefined;

	/** Replies nest this deep, as on Bluesky; deeper ones line up with the last level. */
	const MAX_DEPTH = 3;
	const NETWORK = { mastodon: 'Mastodon', bluesky: 'Bluesky' } as const;
	const where = (mention: ShownMention) => (mention.network ? NETWORK[mention.network] : new URL(mention.url).hostname.replace(/^www\./, ''));

	const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
	const threadLabel = (network: keyof typeof NETWORK | undefined, total: number) => `Thread${network ? ` on ${NETWORK[network]}` : ''} · ${total} posts`;
	const noun = (mention: ShownMention) => (mention.kind === 'like' ? 'favorite' : mention.kind === 'repost' ? 'repost' : mention.kind === 'reply' ? 'reply' : 'mention');

	const items = $derived.by<ContextMenuItem[]>(() => {
		if (!target) return [];
		const person = authorLabel(target);
		const blocked = moderation.blockedAuthors.includes(authorKey(target));
		const items: ContextMenuItem[] = [];
		if (!blocked) {
			items.push(moderation.hidden.includes(target.id)
				? { value: 'show', label: `Show this ${noun(target)}` }
				: { value: 'hide', label: `Hide this ${noun(target)}`, hint: 'Only you will see it' });
		}
		items.push(blocked
			? { value: 'unblock', label: `Show ${person} again`, hint: 'Everything they sent, on every post' }
			: { value: 'block', label: `Hide everything from ${person}`, hint: 'On every post, now and later', destructive: true });
		return items;
	});

	async function openMenu(mention: ShownMention, event: MouseEvent) {
		target = mention;
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		await tick();
		menu?.openAt({ x: box.left, y: box.bottom });
	}

	function say(tone: 'info' | 'error', text: string) {
		clearTimeout(statusTimer);
		status = { tone, text };
		statusTimer = setTimeout(() => (status = null), tone === 'error' ? 6000 : 3000);
	}

	async function onAction(value: string) {
		const mention = target;
		if (!mention || !onModerate) return;
		const person = authorLabel(mention);
		const change: ModerationAction = value === 'hide' || value === 'show' ? { action: value, id: mention.id } : { action: value as 'block' | 'unblock', author: authorKey(mention) };
		const done = { hide: 'Hidden from visitors.', show: 'Showing again.', block: `Everything from ${person} is hidden.`, unblock: `Showing ${person} again.` }[change.action];
		try {
			await onModerate(change);
			say('info', mode === 'demo' ? `${done} Preview only: not saved.` : done);
		} catch (cause) {
			say('error', cause instanceof Error ? cause.message : 'That change wasn’t saved.');
		}
	}
</script>

{#snippet moderate(mention: ShownMention)}
	<Button variant="icon" size="sm" icon="more" label="Moderate {noun(mention)} from {authorLabel(mention)}" onclick={(event: MouseEvent) => openMenu(mention, event)} />
{/snippet}

{#snippet facepile(kind: 'like' | 'repost', icon: string, word: string, mentions: ShownMention[])}
	<!-- Each person once, with a count when they gave several (one per post of a thread). Moderating lists every one, so each can be hidden. -->
	{@const people = canModerate && moderating ? mentions.map((mention) => ({ mention, all: [mention] })) : byPerson(mentions)}
	<div class="facepile">
		<Heading level={4} size="label"><span aria-hidden="true">{icon}</span> {plural(mentions.length, word)}</Heading>
		<ul class="faces">
			{#each people as { mention: person, all } (person.id)}
				{@const badge = all.length > 1 ? `${all.length}×` : undefined}
				{@const title = all.length > 1 ? `${authorLabel(person)}, on ${all.length} posts` : authorLabel(person)}
				<li class="{kind === 'like' ? 'p-like' : 'p-repost'} h-cite" class:hidden={person.hidden}>
					{#if canModerate && moderating}
						<button type="button" class="face-button" aria-label="Moderate {noun(person)} from {authorLabel(person)}{person.hidden ? ' (hidden)' : ''}" title={authorLabel(person)} onclick={(event) => openMenu(person, event)}>
							<Avatar src={person.author.photo} name={person.author.name} />
						</button>
					{:else}
						<a class="p-author h-card u-url" href={person.author.url || person.url} target="_blank" rel="noopener" {title} aria-label={title}>
							<Avatar src={person.author.photo} name={person.author.name} class="u-photo" {badge} />
							<data class="p-name" value={person.author.name}></data>
						</a>
					{/if}
					{#each all as each (each.id)}<data class="u-url" value={each.url}></data>{/each}
				</li>
			{/each}
		</ul>
	</div>
{/snippet}

{#snippet postReactions(icon: string, word: string, mentions: ShownMention[])}
	{#if mentions.length}
		<div class="post-reactions" role="group" aria-label={plural(mentions.length, word)}>
			<span aria-hidden="true">{icon}</span>
			<ul class="faces faces--small">
				{#each mentions as mention (mention.id)}
					<li><a href={mention.author.url || mention.url} target="_blank" rel="noopener" title={authorLabel(mention)} aria-label={authorLabel(mention)}><Avatar src={mention.author.photo} name={mention.author.name} size="xs" /></a></li>
				{/each}
			</ul>
		</div>
	{/if}
{/snippet}

{#snippet replyItem(node: ReplyNode<ShownMention>, depth: number)}
	{@const reply = node.reply}
	<li class="p-comment h-cite reply-item" class:reply-item--nested={depth > 0}>
		<div class="reply" class:hidden={reply.hidden}>
			<Avatar src={reply.author.photo} name={reply.author.name} size={depth > 0 ? 'sm' : 'md'} class="u-photo" />
			<div class="reply-body">
				<div class="reply-author p-author h-card">
					<a class="p-name u-url" href={reply.author.url || reply.url} target="_blank" rel="noopener">{reply.author.name || authorKey(reply)}</a>
					{#if reply.hidden}<span class="hidden-label">Hidden</span>{/if}
				</div>
				<div class="reply-content p-content">
					{#if reply.html}{@html reply.html}{:else}{reply.text}{/if}
				</div>
				<footer class="reply-meta">
					{#if reply.published}
						<time class="dt-published" datetime={reply.published}>{new Date(reply.published).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</time>
						<span aria-hidden="true">·</span>
					{/if}
					<a class="u-url" href={reply.url} target="_blank" rel="noopener">{where(reply)}</a>
				</footer>
			</div>
			{#if canModerate && moderating}{@render moderate(reply)}{/if}
		</div>
		{#if node.replies.length}
			<ol class="reply-list reply-children" class:reply-children--flat={depth + 1 >= MAX_DEPTH} aria-label="Replies to {authorLabel(reply)}">
				{#each node.replies as child (child.reply.id)}
					{@render replyItem(child, depth + 1)}
				{/each}
			</ol>
		{/if}
	</li>
{/snippet}

{#snippet threadItem(post: ThreadPost<ShownMention>)}
	<!-- One network's copy throughout (Bluesky first), so the date doesn't switch post to post. -->
	{@const shown = post.copies[0]}
	{@const links = [...new Map(post.copies.map((copy) => [copy.url, copy])).values()]}
	<li class="thread-item reply-item">
		<div class="reply" class:hidden={post.copies.every((copy) => copy.hidden)}>
			<!-- Casey's own posts wear the site's own picture, not whichever network's profile sent the copy. -->
			<Avatar src={SITE_IDENTITY.photo} name={SITE_IDENTITY.name} size="md" />
			<div class="reply-body">
				<div class="reply-author">
					<a href="/">{SITE_IDENTITY.name}</a>
					<Chip variant="soft" size="xs" aria-label="Post {post.index} of {post.total}">{post.index}/{post.total}</Chip>
				</div>
				<div class="reply-content">
					{#if shown.html}{@html shown.html}{:else}{shown.text}{/if}
				</div>
				<footer class="reply-meta">
					{#if shown.published}
						<time datetime={shown.published}>{new Date(shown.published).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</time>
					{/if}
					{#each links as copy, i (copy.id)}
						{#if shown.published || i}<span aria-hidden="true">·</span>{/if}
						<a href={copy.url} target="_blank" rel="noopener">{where(copy)}</a>
					{/each}
				</footer>
				{#if !(canModerate && moderating)}
					{@const own = reactions(post)}
					{#if own.likes.length || own.reposts.length}
						<div class="post-reaction-row">
							{@render postReactions('⭐', 'favorite', own.likes)}
							{@render postReactions('🔁', 'repost', own.reposts)}
						</div>
					{/if}
				{/if}
			</div>
		</div>
		{#if post.replies.length}
			<ol class="reply-list reply-children" aria-label="Replies to post {post.index}">
				{#each post.replies as child (child.reply.id)}
					{@render replyItem(child, 1)}
				{/each}
			</ol>
		{/if}
	</li>
{/snippet}

{#if any || (canModerate && hiddenCount)}
	<section class="webmentions" id="webmentions">
		<header class="webmentions-header">
			<Heading level={3} size="subtitle">Webmentions</Heading>
			{#if canModerate}
				<Button variant="quiet" size="sm" icon="eye-off" pressed={moderating} onclick={() => (moderating = !moderating)}>
					{moderating ? 'Done' : hiddenCount ? `Moderate (${hiddenCount} hidden)` : 'Moderate'}
				</Button>
			{/if}
		</header>

		{#if groups.likes.length || groups.reposts.length}
			<div class="facepiles">
				{#if groups.likes.length}
					{@render facepile('like', '⭐', 'favorite', groups.likes)}
				{/if}
				{#if groups.reposts.length}
					{@render facepile('repost', '🔁', 'repost', groups.reposts)}
				{/if}
			</div>
		{/if}

		{#each shape.threads as t (t.network ?? 'both')}
			<div class="thread">
				<div class="thread-header">
					<Heading level={4} size="label"><span aria-hidden="true">🧵</span> {threadLabel(t.network, t.total)}</Heading>
					{#if foldable(t.posts)}
						<Button variant="quiet" size="sm" pressed={isOpen(t.network)} onclick={() => (opened[t.network ?? 'both'] = !isOpen(t.network))}>{isOpen(t.network) ? 'Fold thread' : 'Show full thread'}</Button>
					{/if}
				</div>
				<ol class="reply-list thread-list">
					{#each threadRows(t.posts, isOpen(t.network)) as row, i (i)}
						{#if 'post' in row}
							{@render threadItem(row.post)}
						{:else}
							<li class="thread-item reply-item thread-folded">
								<Button variant="quiet" size="sm" onclick={() => (opened[t.network ?? 'both'] = true)}>{plural(row.folded.length, 'more post')}</Button>
							</li>
						{/if}
					{/each}
				</ol>
			</div>
		{/each}

		{#if replyCount}
			<div class="replies">
				<Heading level={4} size="label"><span aria-hidden="true">💬</span> {plural(replyCount, 'reply', 'replies')}</Heading>
				<ol class="reply-list">
					{#each thread as node (node.reply.id)}
						{@render replyItem(node, 0)}
					{/each}
					{#each groups.links as link (link.id)}
						<li class="p-comment h-cite mention" class:hidden={link.hidden}>
							<span aria-hidden="true">🔗</span>
							<span class="mention-text">Linked from <a class="u-url" href={link.url} target="_blank" rel="noopener">{link.author.name || new URL(link.url).hostname.replace(/^www\./, '')}</a>{#if link.hidden}<span class="hidden-label">Hidden</span>{/if}</span>
							{#if canModerate && moderating}{@render moderate(link)}{/if}
						</li>
					{/each}
				</ol>
			</div>
		{/if}

		{#if canModerate}
			<ContextMenu bind:this={menu} {items} title={target ? authorLabel(target) : undefined} {onAction} />
		{/if}
		{#if status}<Notice tone={status.tone}>{status.text}</Notice>{/if}
	</section>
{:else if loading}
	<!-- Named like the list to come, since links to a post's responses lead here before they have loaded. -->
	<section class="webmentions webmentions--loading" id="webmentions" aria-busy="true">
		<p>Loading webmentions…</p>
	</section>
{/if}

<style>
	.webmentions {
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		margin-top: var(--space-7);
		padding-top: var(--space-5);
		border-top: 1px solid var(--border);
	}

	.webmentions-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.webmentions--loading {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}

	.webmentions--loading p {
		margin: 0;
	}

	/* Favorites and reposts sit side by side while both fit, and stack once they don't. */
	.facepiles {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-5) var(--space-7);
	}

	.facepile {
		min-width: 0;
	}

	.faces,
	.reply-list {
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	.faces {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	/* A thread post's own favorites and reposts: small faces under it. */
	.post-reaction-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin-top: var(--space-2);
	}

	.post-reactions {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--fs-xs);
	}

	.faces--small {
		margin: 0;
		gap: var(--space-1);
	}

	.faces a,
	.face-button {
		display: block;
		border-radius: var(--radius-full);
		transition: opacity var(--duration) var(--ease);
	}

	.face-button {
		padding: 0;
		border: 0;
		background: none;
		cursor: pointer;
	}

	.faces a:hover,
	.face-button:hover {
		opacity: 0.8;
	}

	.face-button:focus-visible {
		outline: 2px solid var(--focus-ring, currentColor);
		outline-offset: 2px;
	}

	.hidden {
		opacity: 0.45;
	}

	.faces .hidden {
		filter: grayscale(1);
	}

	.hidden-label {
		margin-left: var(--space-2);
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: var(--fw-normal);
	}

	.reply-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
	}

	/* Avatar widths from the Avatar primitive: md for top-level replies, sm below. */
	.reply-item {
		--reply-avatar: 2.75rem;
	}

	.reply-item--nested {
		--reply-avatar: 2rem;
	}

	.reply-children {
		/* The thread line runs down from the parent's avatar, as on Bluesky. */
		margin: var(--space-3) 0 0 calc(var(--reply-avatar) / 2 - 1px);
		padding-left: calc(var(--reply-avatar) / 2 + var(--space-1));
		border-left: 2px solid var(--border);
		gap: var(--space-4);
	}

	/* Past the deepest level, replies stay at that level instead of narrowing further. */
	.reply-children--flat :global(.reply-children) {
		margin-left: 0;
		padding-left: 0;
		border-left: 0;
	}

	.thread-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
	}

	.thread-item {
		position: relative;
	}

	/* One line joins the thread's posts, avatar to avatar, as on Bluesky and Mastodon. */
	.thread-item:not(:last-child)::before {
		content: '';
		position: absolute;
		top: calc(var(--reply-avatar) + var(--space-1));
		bottom: calc(var(--space-1) - var(--space-5));
		left: calc(var(--reply-avatar) / 2 - 1px);
		border-left: 2px solid var(--border);
	}

	/* Folded posts: a dotted stretch of the line, and a button to open the whole thread. */
	.thread-folded {
		display: flex;
		align-items: center;
		min-height: var(--reply-avatar);
		padding-left: calc(var(--reply-avatar) + var(--space-1));
	}

	.thread-folded::before,
	.thread-folded:not(:last-child)::before {
		content: '';
		position: absolute;
		top: 0;
		bottom: calc(var(--space-1) - var(--space-5));
		left: calc(var(--reply-avatar) / 2 - 2px);
		border-left: 4px dotted var(--text-muted);
	}

	.thread-folded:last-child::before {
		bottom: 0;
	}

	.reply-author :global(.chip) {
		margin-left: var(--space-2);
		font-weight: var(--fw-normal);
		vertical-align: 0.1em;
	}

	.reply {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
	}

	.reply-body {
		flex: 1;
		min-width: 0;
	}

	.reply-author {
		font-weight: var(--fw-semibold);
		line-height: var(--lh-snug);
	}

	.reply-content {
		margin-top: var(--space-1);
		line-height: var(--lh-normal);
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}

	.reply-content :global(p) {
		margin: 0 0 var(--space-2);
	}

	.reply-meta,
	.mention {
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.reply-meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4em;
		margin-top: var(--space-2);
		font-size: var(--fs-xs);
	}

	.mention {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		overflow-wrap: anywhere;
	}

	.mention-text {
		flex: 1;
		min-width: 0;
	}

	.webmentions a,
	.reply-content :global(a) {
		color: inherit;
		text-decoration-thickness: from-font;
		text-underline-offset: var(--underline-offset);
	}

	.reply-author a {
		text-decoration: none;
	}

	.reply-author a:hover {
		text-decoration: underline;
	}
</style>
