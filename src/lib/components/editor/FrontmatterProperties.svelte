<script lang="ts" module>
	export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
	export interface ReadOnlyRow { key: string; values: Json[] }
</script>

<script lang="ts">
	import { formatAbsoluteDate } from '$lib/utils/formatDate';
	import Icon, { type IconName } from '$lib/components/ui/Icon.svelte';
	import { SLUG_PATTERN, slugify } from '$lib/post-slug';
	import PreviewStrip from '$lib/components/ui/PreviewStrip.svelte';
	import MiniPost from '$lib/components/ui/MiniPost.svelte';
	import Thumbnail from '$lib/components/ui/Thumbnail.svelte';
	import { hostOf, looksLikeImage, networkOfLink, photosByPost, pictureOf, type PreviewNetwork, type PreviewPhoto } from '$lib/property-previews';

	interface Props {
		/** Editable text properties, as { key: [values] }. Bound, and posted as JSON under `name`. */
		properties: Record<string, string[]>;
		/** Rows shown but not editable: dates, photos and protocol bookkeeping. */
		readOnly?: ReadOnlyRow[];
		published?: string;
		updated?: string;
		status: 'published' | 'draft';
		/** Hidden field that carries the properties to the server. */
		name?: string;
		/** The last segment of the post's address, posted as `slug`. Leave undefined to hide the row. */
		slug?: string;
		/** The slug the post is saved under, so a change can say where the old address goes. */
		savedSlug?: string;
		/** The address before the slug, such as /2026/11/14/. */
		address?: string;
		/** A better slug to offer, usually made from the title. */
		suggestedSlug?: string;
		/** Whether the rows show. They start folded away under the heading. */
		open?: boolean;
		/** The post's attached photos, so the social copies' rows can show which go on each post. */
		photos?: PreviewPhoto[];
	}

	let { properties = $bindable(), readOnly = [], published, updated, status = $bindable('published'), name = 'properties', slug = $bindable(), savedSlug, address = '', suggestedSlug, open = $bindable(false), photos = [] }: Props = $props();
	const slugInvalid = $derived(slug !== undefined && !SLUG_PATTERN.test(slug) && slug !== savedSlug);
	const slugMoved = $derived(slug !== undefined && savedSlug !== undefined && slug !== savedSlug && !slugInvalid);
	const suggestion = $derived(suggestedSlug ? slugify(suggestedSlug, 80) : '');

	/** Properties that are lists even with one value. */
	const LISTS = new Set(['category', 'syndication', 'pesos-source', 'pesos-date-source', 'quotation-of', 'photo', 'video', 'audio', 'children', 'ingredient']);
	const LABELS: Record<string, string> = { category: 'tags', 'syndication-thread': 'thread', 'syndication-thread-bluesky': 'bluesky', 'syndication-thread-mastodon': 'mastodon', 'syndication-photo': 'photos' };
	const SUGGESTIONS = ['summary', 'category', 'syndication', 'in-reply-to', 'bookmark-of', 'like-of', 'repost-of', 'quotation-of', 'location', 'rsvp'];

	type Kind = 'tags' | 'list' | 'url' | 'text' | 'date' | 'object' | 'locked' | 'posts' | 'photos';
	const isUrl = (value: string) => /^https?:\/\/\S+$/.test(value);
	function kind(key: string, values: string[]): Kind {
		if (key === 'category') return 'tags';
		if (key === 'syndication' || THREADS.has(key)) return 'posts';
		if (PHOTO_KEYS.has(key) || (values.length > 1 && values.every(looksLikeImage))) return 'photos';
		if (LISTS.has(key) || values.length > 1) return 'list';
		return isUrl(values[0] ?? '') || ['in-reply-to', 'bookmark-of', 'like-of', 'repost-of'].includes(key) ? 'url' : 'text';
	}
	const icons: Record<Kind | 'status', IconName> = { date: 'calendar', status: 'status', tags: 'hash', list: 'properties', url: 'link', text: 'text', object: 'box', locked: 'lock', posts: 'properties', photos: 'image' };

	/** Rows drawn as a sideways row of tiny previews instead of pills. */
	const THREADS = new Map<string, PreviewNetwork | undefined>([['syndication-thread', undefined], ['syndication-thread-bluesky', 'bluesky'], ['syndication-thread-mastodon', 'mastodon']]);
	const PHOTO_KEYS = new Set(['syndication-photo', 'photo', 'featured-photo']);
	/** A property's values, whether it is editable or shown read-only. */
	const raw = (key: string): Json[] | undefined => properties[key] ?? readOnly.find(row => row.key === key)?.values;
	const strings = (values: Json[] | undefined) => (values ?? []).filter((value): value is string => typeof value === 'string');
	/** Attached photos, then the pictures from the text: the order the placement properties count in. */
	const copyPhotos = $derived([...photos, ...(raw('syndication-photo') ?? []).flatMap(value => pictureOf(value) ?? [])]);
	const placed = $derived(Object.fromEntries((['bluesky', 'mastodon', ''] as const).map(network =>
		[network, photosByPost(copyPhotos, raw(network ? `syndication-photo-post-${network}` : '') ?? raw('syndication-photo-post'))])));
	const threadOf = (network: PreviewNetwork | undefined) => strings((network && raw(`syndication-thread-${network}`)) || raw('syndication-thread'));
	const linksOf = (network: PreviewNetwork) => strings(raw('syndication')).filter(link => networkOfLink(link) === network);
	interface Preview { text: string; meta?: string; href?: string; photos: PreviewPhoto[] }
	/** A post of a social copy, with the link it was sent to when there is one. */
	function threadPost(network: PreviewNetwork | undefined, text: string, index: number, count: number): Preview {
		const href = network ? linksOf(network)[index] : undefined;
		return { text, meta: `${href ? hostOf(href) : network ?? 'thread'} · ${index + 1}/${count}`, href, photos: placed[network ?? '']?.get(index) ?? [] };
	}
	/** A syndication link, with the text and photos of the post it is when the copy is stored. */
	function sentPost(link: string, values: string[]): Preview {
		const network = networkOfLink(link);
		if (!network) return { text: display(link).replace(/^[^/]+/, ''), meta: hostOf(link), href: link, photos: [] };
		const index = values.filter(value => networkOfLink(value) === network).indexOf(link);
		const thread = threadOf(network);
		return { text: thread[index] ?? '', meta: `${hostOf(link)} · ${index + 1}`, href: link, photos: placed[network]?.get(index) ?? [] };
	}
	const previewOf = (key: string, values: string[], value: string, index: number) =>
		key === 'syndication' ? sentPost(value, values) : threadPost(THREADS.get(key), value, index, values.length);
	const keyIcons: Record<string, IconName> = { featured: 'image', photo: 'image' };

	let adding = $state(false);
	let newKey = $state('');
	let newValue = $state('');
	let keyError = $state('');
	const drafts: Record<string, string> = $state({});

	const json = $derived(JSON.stringify(properties));
	const display = (value: string) => value.replace(/^https?:\/\/(www\.)?/, '');

	function setSingle(key: string, value: string) { properties[key] = [value]; }
	function addValue(key: string) {
		const value = (drafts[key] ?? '').trim().replace(key === 'category' ? /^#/ : /^$/, '');
		const values = key === 'category' ? value.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean) : value ? [value] : [];
		if (values.length) properties[key] = [...new Set([...(properties[key] ?? []), ...values])];
		drafts[key] = '';
	}
	function removeValue(key: string, index: number) { properties[key] = properties[key].filter((_, i) => i !== index); }
	function removeProperty(key: string) { const { [key]: _, ...rest } = properties; properties = rest; }
	function listKeydown(event: KeyboardEvent, key: string) {
		// Enter that confirms a character being composed is not the end of the value.
		if (event.isComposing) return;
		if (event.key === 'Enter' || (event.key === ',' && key === 'category')) { event.preventDefault(); addValue(key); }
		else if (event.key === 'Backspace' && !drafts[key] && properties[key]?.length) removeValue(key, properties[key].length - 1);
	}
	function addProperty() {
		const key = newKey.trim().toLowerCase();
		if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key)) { keyError = 'Use lowercase letters, numbers and hyphens.'; return; }
		if (key in properties || readOnly.some(row => row.key === key) || ['content', 'name', 'published', 'updated', 'post-status'].includes(key)) { keyError = `This post already has ${key}.`; return; }
		properties[key] = newValue.trim() ? (key === 'category' ? newValue.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean) : [newValue.trim()]) : [];
		newKey = ''; newValue = ''; keyError = ''; adding = false;
	}
	function describe(row: ReadOnlyRow): string {
		if (row.values.every(value => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')) return row.values.join(', ');
		const n = row.values.length;
		return `${n} ${n === 1 ? 'item' : 'items'}`;
	}
	function urlOf(value: Json): string | undefined {
		if (typeof value === 'string' && isUrl(value)) return value;
		if (value && typeof value === 'object' && !Array.isArray(value)) {
			const url = value.url ?? value.value;
			if (typeof url === 'string' && isUrl(url)) return url;
		}
	}
</script>

{#snippet icon(name: keyof typeof icons)}<Icon name={icons[name]} size={16} />{/snippet}

<section class="properties" aria-label="Properties">
	<input type="hidden" {name} value={json} />
	<input type="hidden" name="status" value={status} />
	<button type="button" class="heading" aria-expanded={open} onclick={() => { open = !open; }}>
		<span class="caret" class:open aria-hidden="true">›</span> Properties
	</button>
	{#if open}
		<dl>
			{#if published}
				<div class="row">
					<dt>{@render icon('date')}date</dt>
					<dd class="static" title={published}>{formatAbsoluteDate(published)}</dd>
				</div>
			{/if}
			{#if updated}
				<div class="row">
					<dt>{@render icon('date')}updated</dt>
					<dd class="static" title={updated}>{formatAbsoluteDate(updated)}</dd>
				</div>
			{/if}
			{#if slug !== undefined}
				<div class="row slug">
					<dt><label for="property-slug">{@render icon('url')}slug</label></dt>
					<dd>
						<div class="single address">
							<span class="prefix" aria-hidden="true">{address}</span>
							<input id="property-slug" class="inline mono" name="slug" bind:value={slug} aria-describedby="property-slug-note" aria-invalid={slugInvalid} autocomplete="off" autocapitalize="off" spellcheck="false"
								onblur={() => { if (slug !== savedSlug) slug = slugify(slug ?? '') || savedSlug; }} />
						</div>
						<p id="property-slug-note" class="note" class:shown={slugMoved || slugInvalid} aria-live="polite">
							{#if slugInvalid}Use letters, numbers and hyphens.
							{:else if slugMoved}Saving moves the post. {address}{savedSlug}/ will redirect here.
								<button type="button" class="text-button" onclick={() => { slug = savedSlug; }}>Keep {savedSlug}</button>
							{/if}
						</p>
						{#if suggestion && suggestion !== slug && suggestion !== savedSlug}
							<p class="note suggest"><button type="button" class="text-button" onclick={() => { slug = suggestion; }}>Use {suggestion}</button></p>
						{/if}
					</dd>
				</div>
			{/if}
			<div class="row">
				<dt><label for="property-status">{@render icon('status')}status</label></dt>
				<dd>
					<select id="property-status" class="inline" bind:value={status}>
						<option value="published">Published</option>
						<option value="draft">Draft</option>
					</select>
				</dd>
			</div>
			{#each Object.keys(properties) as key (key)}
				{@const values = properties[key]}
				{@const type = kind(key, values)}
				<div class="row">
					<dt><label for="property-{key}"><Icon name={keyIcons[key] ?? icons[type]} size={16} />{LABELS[key] ?? key}</label></dt>
					<dd>
						{#if type === 'posts'}
							<PreviewStrip label={LABELS[key] ?? key}>
								{#each values as value, index (index)}
									{@const preview = previewOf(key, values, value, index)}
									<MiniPost {...preview} removeLabel="Remove {preview.meta ?? value}" onremove={() => removeValue(key, index)} />
								{/each}
								<input id="property-{key}" class="inline add strip-add" bind:value={drafts[key]} placeholder={values.length ? '' : 'Add a value'} autocomplete="off" spellcheck="false" onkeydown={event => listKeydown(event, key)} onblur={() => addValue(key)} />
							</PreviewStrip>
						{:else if type === 'photos'}
							<PreviewStrip label={LABELS[key] ?? key}>
								{#each values as value, index (index)}<span class="photo"><Thumbnail src={value} href={value} /><button type="button" aria-label="Remove {value}" onclick={() => removeValue(key, index)}>×</button></span>{/each}
								<input id="property-{key}" class="inline add strip-add" bind:value={drafts[key]} placeholder={values.length ? '' : 'Add a value'} autocomplete="off" spellcheck="false" onkeydown={event => listKeydown(event, key)} onblur={() => addValue(key)} />
							</PreviewStrip>
						{:else if type === 'tags' || type === 'list'}
							<div class="pills">
								{#each values as value, index (index)}
									<span class="pill" class:tag={type === 'tags'} title={value}>
										{#if isUrl(value)}<a href={value} target="_blank" rel="noopener noreferrer">{display(value)}</a>{:else}<span>{type === 'tags' ? `#${value}` : value}</span>{/if}
										<button type="button" aria-label="Remove {value}" onclick={() => removeValue(key, index)}>×</button>
									</span>
								{/each}
								<input id="property-{key}" class="inline add" bind:value={drafts[key]} placeholder={values.length ? '' : type === 'tags' ? 'Add tags' : 'Add a value'} autocomplete="off" autocapitalize="off" spellcheck="false" onkeydown={event => listKeydown(event, key)} onblur={() => addValue(key)} />
							</div>
						{:else}
							<div class="single">
								<input id="property-{key}" class="inline" class:mono={type === 'url'} type={type === 'url' ? 'url' : 'text'} value={values[0] ?? ''} oninput={event => setSingle(key, event.currentTarget.value)} autocomplete="off" spellcheck={type !== 'url'} />
								{#if type === 'url' && isUrl(values[0] ?? '')}<a class="open" href={values[0]} target="_blank" rel="noopener noreferrer" aria-label="Open {key}">↗</a>{/if}
							</div>
						{/if}
					</dd>
					<button type="button" class="remove" aria-label="Remove the {key} property" title="Remove property" onclick={() => removeProperty(key)}>×</button>
				</div>
			{/each}
			{#each readOnly as row (row.key)}
				{@const urls = row.values.map(urlOf).filter((url): url is string => !!url)}
				{@const pictures = row.values.map(pictureOf).filter((picture): picture is PreviewPhoto => !!picture)}
				{@const asPhotos = pictures.length > 0 && pictures.length === row.values.length && (PHOTO_KEYS.has(row.key) || pictures.every(picture => looksLikeImage(picture.url)))}
				<div class="row locked" title="Edit this property in the source file">
					<dt>{@render icon(asPhotos ? 'photos' : row.values.every(value => typeof value !== 'object' || value === null) ? 'locked' : 'object')}{LABELS[row.key] ?? row.key}</dt>
					<dd class="static" class:strip={asPhotos}>
						{#if asPhotos}
							<PreviewStrip label={LABELS[row.key] ?? row.key}>{#each pictures as picture, index (index)}<Thumbnail src={picture.url} alt={picture.alt} href={picture.url} />{/each}</PreviewStrip>
						{:else if urls.length && urls.length === row.values.length}
							<span class="pills">{#each urls as url, index (index)}<span class="pill"><a href={url} target="_blank" rel="noopener noreferrer">{display(url)}</a></span>{/each}</span>
						{:else}{describe(row)}{/if}
					</dd>
				</div>
			{/each}
		</dl>
		{#if adding}
			<div class="new">
				<input class="inline key" list="property-suggestions" bind:value={newKey} placeholder="property" aria-label="Property name" autocomplete="off" autocapitalize="off" spellcheck="false" onkeydown={event => { if (event.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); addProperty(); } else if (event.key === 'Escape') adding = false; }} />
				<input class="inline" bind:value={newValue} placeholder="value" aria-label="Value" autocomplete="off" onkeydown={event => { if (event.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); addProperty(); } else if (event.key === 'Escape') adding = false; }} />
				<button type="button" class="text-button" onclick={addProperty}>Add</button>
				<datalist id="property-suggestions">{#each SUGGESTIONS.filter(key => !(key in properties)) as key (key)}<option value={key}></option>{/each}</datalist>
			</div>
			{#if keyError}<p class="error" role="alert">{keyError}</p>{/if}
		{:else}
			<button type="button" class="text-button add-property" onclick={() => { adding = true; }}>+ Add property</button>
		{/if}
	{/if}
</section>

<style>
	.properties { margin: 0 0 var(--space-5); font-size: var(--fs-sm); }
	.heading { display: inline-flex; align-items: center; gap: var(--space-1); padding: var(--space-1) 0; border: 0; background: none; color: var(--text-muted); font: inherit; font-size: var(--fs-xs); letter-spacing: var(--tracking-wide); text-transform: uppercase; cursor: pointer; }
	.heading:hover { color: var(--text-primary); }
	.caret { display: inline-block; transition: transform var(--duration) var(--ease); }
	.caret.open { transform: rotate(90deg); }
	dl { margin: var(--space-1) 0 0; }
	.row { display: grid; grid-template-columns: minmax(7rem, 11rem) 1fr 1.75rem; align-items: start; gap: var(--space-2); padding: 2px 0; border-radius: var(--radius-sm); }
	.row:hover { background: var(--surface-1); }
	dt, dt label { display: flex; align-items: center; gap: var(--space-2); min-width: 0; padding: 0.3rem var(--space-1); color: var(--text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: default; }
	dt label { padding: 0; }
	dd { min-width: 0; margin: 0; }
	.static { padding: 0.3rem var(--space-1); color: var(--text-secondary); overflow-wrap: anywhere; }
	.locked .static { color: var(--text-muted); }
	.single { display: flex; align-items: center; gap: var(--space-1); }
	.inline { box-sizing: border-box; width: 100%; min-width: 0; padding: 0.3rem var(--space-1); border: 1px solid transparent; border-radius: var(--radius-sm); background: transparent; color: var(--text-primary); font: inherit; line-height: var(--lh-snug); }
	.inline:hover { border-color: var(--border); }
	.inline:focus { border-color: var(--border-strong); background: var(--surface-sunken); outline: none; }
	.inline.mono { font-family: var(--font-mono); font-size: var(--fs-xs); }
	select.inline { width: auto; cursor: pointer; }
	select.inline option { color: initial; }
	.pills { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-1); padding: 2px 0; }
	.pill { display: inline-flex; align-items: center; gap: 2px; max-width: calc(100% - 2.75rem); padding: 1px 2px 1px var(--space-2); border-radius: var(--radius-full); background: var(--surface-2); line-height: var(--lh-snug); }
	.pill > a, .pill > span { overflow: hidden; color: inherit; text-overflow: ellipsis; white-space: nowrap; }
	.pill > a { text-decoration: none; }
	.pill > a:hover { text-decoration: underline; text-underline-offset: var(--underline-offset); }
	.locked .pill { padding-right: var(--space-2); background: var(--surface-1); }
	.pill button, .remove { flex: none; width: 1.25rem; height: 1.25rem; padding: 0; border: 0; border-radius: var(--radius-full); background: none; color: var(--text-muted); font: inherit; line-height: 1; cursor: pointer; }
	.pill button:hover, .remove:hover { background: var(--surface-3); color: var(--text-primary); }
	.remove { margin-top: 0.3rem; opacity: 0; }
	.row:hover .remove, .remove:focus-visible { opacity: 1; }
	.add { flex: 1 1 2rem; width: auto; min-width: 2rem; }
	.add:placeholder-shown:not(:focus) { padding-inline: 0; }
	.strip-add { flex: none; align-self: center; width: 6rem; }
	.static.strip { padding: 0; }
	.photo { position: relative; }
	.photo button { position: absolute; top: 2px; right: 2px; background: var(--surface-3); opacity: 0; }
	.photo:hover button, .photo button:focus-visible { opacity: 1; }
	@media (hover: none) { .photo button { opacity: 1; } }
	.open { padding: 0 var(--space-1); color: var(--text-muted); text-decoration: none; }
	.open:hover { color: var(--text-primary); }
	.new { display: grid; grid-template-columns: minmax(7rem, 11rem) 1fr auto; gap: var(--space-2); margin-top: var(--space-1); }
	.new .key { font-family: var(--font-mono); font-size: var(--fs-xs); }
	.text-button { padding: 0.3rem var(--space-1); border: 0; border-radius: var(--radius-sm); background: none; color: var(--text-muted); font: inherit; cursor: pointer; }
	.text-button:hover { background: var(--surface-1); color: var(--text-primary); }
	.add-property { margin-top: var(--space-1); }
	.address { gap: 0; }
	.prefix { flex: none; padding-left: var(--space-1); color: var(--text-muted); font-family: var(--font-mono); font-size: var(--fs-xs); }
	.address .inline { padding-left: 1px; }
	.inline[aria-invalid='true'] { border-color: var(--border-strong); }
	/* Notes under the slug: what saving does, and a title-based slug while the row has focus. */
	.note { display: none; margin: 0; padding: 0 var(--space-1) var(--space-1); color: var(--text-muted); font-size: var(--fs-xs); line-height: var(--lh-snug); overflow-wrap: anywhere; }
	.note.shown, .slug:focus-within .suggest { display: block; }
	.note .text-button { padding: 0 var(--space-1); color: var(--text-secondary); font-size: inherit; text-decoration: underline; text-underline-offset: var(--underline-offset); }
	.error { margin: var(--space-1) 0 0; color: var(--text-primary); font-size: var(--fs-xs); }
	@media (hover: none) { .remove { opacity: 1; } }
	@media (max-width: 30rem) {
		.row { grid-template-columns: 7.5rem 1fr 1.75rem; }
		.new { grid-template-columns: 1fr; }
	}
</style>
