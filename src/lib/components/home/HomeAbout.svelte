<script lang="ts">
	import type { Component } from 'svelte';
	import { cleanLink, type HomeAbout, type HomeAboutHtml, type HomeLink } from '$lib/home-about';
	import { SITE_IDENTITY, type SiteIdentity } from '$lib/identity';
	import { localizeLinks } from '$lib/wiki/links';
	import HCard from '$lib/components/HCard.svelte';
	import { Button, InlineEdit, Spinner } from '$lib/components/ui';
	import HCardFields from './HCardFields.svelte';

	type Part = 'currently' | 'exploring' | 'card';

	interface Props {
		about: HomeAbout;
		/** The two sections as HTML. */
		html: HomeAboutHtml;
		/** Who the h-card is for; its bio and links come from `about`. */
		identity?: SiteIdentity;
		/** Shows a pencil on each part. */
		editable?: boolean;
		/** Keeps the parts given. Throws with what to tell the owner when it couldn't. */
		save?: (patch: Partial<HomeAbout>) => Promise<void>;
		/** Which parts to draw, for a page that sets them apart. */
		parts?: Part[];
		/** Other names for the sections. */
		titles?: Partial<Record<'currently' | 'exploring', string>>;
		/** Shows only the first paragraph of each section; its editor still holds all of it. */
		brief?: boolean;
		/** Where the rest of a brief section is read. */
		moreHref?: string;
	}

	let { about, html, identity = SITE_IDENTITY, editable = false, save, parts = ['currently', 'exploring', 'card'], titles = {}, brief = false, moreHref }: Props = $props();

	const all = [{ id: 'currently', title: 'Currently' }, { id: 'exploring', title: 'Exploring' }] as const;
	const sections = $derived(all.filter(({ id }) => parts.includes(id)).map(({ id, title }) => ({ id, title: titles[id] ?? title })));
	/** A section as shown: all of it, or its first paragraph. */
	const shown = (text: string) => (brief ? text.slice(0, text.indexOf('</p>') + 4 || undefined) : text);

	let editing = $state<Part | null>(null);
	let busy = $state(false);
	let error = $state('');
	let text = $state('');
	let bio = $state('');
	let links = $state<HomeLink[]>([]);
	// The rich editor is large, so it is fetched when a pencil is first pressed.
	let Editor = $state<Component<{ value: string; label: string }> | null>(null);

	function edit(part: Part) {
		editing = part;
		error = '';
		if (part === 'card') {
			bio = about.bio;
			links = about.links.map((link) => ({ ...link }));
		} else {
			text = about[part];
			if (!Editor) void import('$lib/components/MarkdownEditor.svelte').then((module) => (Editor = module.default as unknown as typeof Editor));
		}
	}

	const canSave = $derived(editing === 'card' ? !!bio.trim() && links.every((link) => cleanLink(link)) : !!text.trim());

	async function keep() {
		if (!editing || !save) return;
		busy = true;
		error = '';
		try {
			await save(editing === 'card' ? { bio, links } : { [editing]: text });
			editing = null;
		} catch (cause) {
			error = cause instanceof Error ? cause.message : 'That wasn’t saved. Try again in a moment.';
		} finally {
			busy = false;
		}
	}

	const open = (part: Part) => editing === part;
</script>

<!--
	The homepage under the fold: Currently and Exploring side by side, then the representative
	h-card. For the owner each of the three has a pencil that edits it where it stands.
-->
{#if sections.length}
<div class="two-column-section" class:alone={sections.length === 1}>
	{#each sections as section (section.id)}
		<section class="info-section" id={section.id}>
			<InlineEdit label={section.title} {editable} editing={open(section.id)} {busy} {error} {canSave} onedit={() => edit(section.id)} onsave={keep} oncancel={() => (editing = null)}>
				<h2>{section.title}</h2>
				<!-- Sanitized where it is rendered (renderContent). -->
				<div class="words">{@html localizeLinks(shown(html[section.id]))}</div>
				{#if brief && moreHref}<p class="more"><Button size="sm" variant="quiet" href={moreHref}>More</Button></p>{/if}
				{#snippet editor()}
					<h2>{section.title}</h2>
					{#if Editor}
						<div class="editor"><Editor bind:value={text} label={section.title} /></div>
					{:else}
						<Spinner label="Opening the editor" />
					{/if}
				{/snippet}
			</InlineEdit>
		</section>
	{/each}
</div>
{/if}
{#if parts.includes('card')}
<!-- The representative h-card: who this site belongs to, and the profiles that link back (rel=me). -->
<div class="profile-card">
	<InlineEdit label="bio and links" {editable} editing={open('card')} {busy} {error} {canSave} onedit={() => edit('card')} onsave={keep} oncancel={() => (editing = null)}>
		<div class:room={editable}><HCard identity={{ ...identity, note: about.bio, profiles: about.links }} /></div>
		{#snippet editor()}<HCardFields bind:bio bind:links />{/snippet}
	</InlineEdit>
</div>
{/if}

<style>
	.two-column-section {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--spacing-lg);
	}

	.two-column-section.alone {
		grid-template-columns: 1fr;
	}

	.more {
		display: flex;
		margin: 0;
	}

	/* Clear of the pinned navigation when jumped to from the menu. */
	.info-section {
		min-width: 0;
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	.info-section h2 {
		font-size: var(--fs-2xl);
		font-weight: var(--fw-regular);
		margin-bottom: 1rem;
		color: var(--text-primary);
		line-height: 1.3;
		letter-spacing: var(--tracking-tight);
	}

	.words :global(p) {
		margin-bottom: 1rem;
	}

	.words :global(ul) {
		list-style: none;
		padding: 0;
		margin: 0;
	}

	.words :global(li) {
		margin-bottom: 0.5rem;
	}

	.words :global(li strong) {
		font-variant: small-caps;
		text-transform: lowercase;
		font-weight: var(--fw-semibold);
		letter-spacing: 0.02em;
	}

	.words :global(a) {
		color: inherit;
		text-underline-offset: var(--underline-offset);
	}

	.editor {
		font-size: var(--fs-base);
		font-weight: var(--fw-regular);
	}

	.profile-card {
		margin-top: var(--spacing-lg);
		padding-top: var(--spacing-md);
		border-top: 1px solid var(--border-subtle);
	}

	/* Keeps the card's first line out from under the pencil. */
	.room {
		padding-right: var(--space-7);
	}

	@media (max-width: 1024px) {
		.two-column-section {
			gap: var(--spacing-md);
		}
	}

	@media (max-width: 768px) {
		.two-column-section {
			grid-template-columns: 1fr;
		}

		.info-section h2 {
			font-size: 1.5rem;
		}
	}
</style>
