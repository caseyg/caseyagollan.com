<script lang="ts">
	import { flushSync, onMount, untrack } from 'svelte';
	import { TriggerMenu, TriggerMenuContent, TriggerMenuGroup, TriggerMenuGroupLabel, TriggerMenuItem, TriggerMenuList, TriggerMenuStatus, type TriggerDefinition } from '@ui-sdk/svelte/trigger-menu';
	import type { TextEditorAdapter } from '@ui-sdk/core/trigger-menu';
	import type { LexicalEditor } from 'lexical';
	import { Textarea } from '@ui-sdk/svelte/textarea';
	import Button from '../ui/Button.svelte';
	import CombineDrafts from './CombineDrafts.svelte';
	import Icon, { type IconName } from '../ui/Icon.svelte';
	// Suggestions are drawn as a menu, whose styles live with it.
	import '../ui/ChoiceMenu.svelte';
	import { dropPlace } from '../ui/sortable-list';
	import type { IndexItem } from '$lib/post-index';
	import { tagKey } from '$lib/tag-tree';
	import { draftRef, isDraftRef, sameRef, type CombinedDrafts, type NewTitle, type OutlineCandidate, type OutlineLine } from '$lib/tag-outline';
	// Svelte keeps names that start with $ for itself, so Lexical's are reached through their modules.
	import * as ops from '$lib/series-outliner/editor';
	import * as nodes from '$lib/series-outliner/nodes';
	import { carried, find, isHeading, levelOf, plainNames, rewritten, seriesParts, tagOf, spotFor, type Range, type Spot } from '$lib/series-outliner/rows';
	import * as suggest from '$lib/series-outliner/suggest';

	interface Props {
		/** What the outline holds when it opens. A line with no `ref` is words alone. */
		lines: OutlineLine[];
		/** Everything a line can link, each with the tags it carries. */
		pool?: OutlineCandidate[];
		/** The series this is the outline of. Without it the document holds every series, each under a heading. */
		tag?: string;
		/** With every series: nested in one another, `Tab` putting one under the last, instead of one after another. */
		nest?: boolean;
		/** With every series, what is drawn under a series' name (`bare` with no lines under it): what its tag says, and where it sits. */
		about?: (tag: string, bare: boolean) => nodes.About;
		/** A tag's description, whole, to be written in its place under the name. */
		describe?: (tag: string) => string;
		ondescribe?: (tag: string, description: string) => void;
		/** Where it sits was pressed, or Details on the name's line; the element is the line. */
		ondetails?: (tag: string, element: HTMLElement) => void;
		/** For a document with only some of the series: the lines of one there is already, brought in when its name is given. */
		pull?: (tag: string) => OutlineLine[];
		/** For a narrow column beside something else. */
		small?: boolean;
		label?: string;
		onlines?: (lines: OutlineLine[]) => void;
		/** Lets a draft be dropped onto another, which asks and then makes them one, at once: every copy of the lines and the pool has to follow (`combinedRows`, `combinedPool`). */
		oncombined?: (change: CombinedDrafts<OutlineLine>) => void;
		/** What combining needs. */
		csrf?: string;
		/** Combines on the page only, for Storybook and `?owner=demo`. */
		demo?: boolean;
		/** The draft being written beside this, which is never combined here. */
		locked?: string;
	}

	let { lines, pool = [], tag, nest = false, about, describe, ondescribe, ondetails, pull, small = false, label = 'Outline', onlines, oncombined, csrf = '', demo = false, locked }: Props = $props();
	const every = $derived(tag === undefined);

	let holder: HTMLDivElement;
	let paper: HTMLDivElement;
	let editor: LexicalEditor | undefined;
	let adapter = $state<TextEditorAdapter>();
	let empty = $state(untrack(() => !lines.length));

	/** The document as it stands, for leaving out what is already in the series. */
	let rows = $state.raw<OutlineLine[]>(untrack(() => lines));

	/** Everything a line can link, by the titles written here. One taken off and linked again keeps its new title. */
	let renamed = $state.raw<ReadonlyMap<string, string>>(new Map());
	const links = $derived(renamed.size ? pool.map((one) => ({ ...one, title: (one.named !== undefined && renamed.get(sameRef(one.ref))) || one.title })) : pool);
	function rename(next: OutlineLine[]) {
		const now = new Map(renamed);
		for (const row of next) if (row.named !== undefined) now.delete(sameRef(row.ref));
		for (const { ref, title } of rewritten(next)) now.set(sameRef(ref), title);
		if (now.size !== renamed.size || [...now].some(([ref, title]) => renamed.get(ref) !== title)) renamed = now;
	}

	/* Suggestions. */
	let open = $state(false);
	/** Read from the document at every change: the menu only tells of what is typed while it is open. */
	let typed = $state.raw<suggest.Typed | null>(null);
	const LIMIT = 8;
	const anything = { spaces: true, pattern: /[^\n]/u, maxLength: 120, filter: () => true } as const;
	const triggers: TriggerDefinition[] = [
		{ char: '[[', boundary: 'anywhere', ...anything },
		{ char: '#', boundary: 'start', ...anything },
		{ char: suggest.WORDS, boundary: 'start', ...anything }
	];
	const isTag = (one: OutlineCandidate) => one.ref.startsWith('/tags/');
	const shown = $derived.by(() => {
		if (!typed) return [];
		const { suggests, query, heading, series } = typed;
		const parts = every ? seriesParts(plainNames(rows)).parts : [{ tag: tag!, lines: rows }];
		const here = tagKey(every ? (series ?? '') : tag!);
		const held = new Set(heading ? parts.map((part) => sameRef(`/tags/${tagKey(part.tag)}/`)) : (parts.find((part) => tagKey(part.tag) === here)?.lines ?? []).map((line) => sameRef(line.ref)));
		if (!heading) held.add(sameRef(`/tags/${here}/`));
		const fits = heading || suggests === 'tag' ? isTag : suggests === 'link' ? (one: OutlineCandidate) => !isTag(one) : (one: OutlineCandidate) => !!one.draft;
		const free = links.filter((one) => fits(one) && one.title && !held.has(sameRef(one.ref)));
		// What carries the series' tag comes first, and is all there is to see until something is typed.
		const near = free.filter((one) => one.tags?.includes(here));
		if (!query.trim() && near.length) return near.slice(0, LIMIT);
		return find([...near, ...free.filter((one) => !one.tags?.includes(here))], query, LIMIT);
	});
	const KINDS: Record<NonNullable<OutlineCandidate['kind']>, [string, IconName]> = { draft: ['Drafts', 'drafts'], post: ['Posts', 'article'], series: ['Series', 'list-ordered'], tag: ['Tags', 'hash'] };
	const kindOf = (one: OutlineCandidate) => one.kind ?? (one.draft ? 'draft' : isTag(one) ? 'tag' : 'post');
	const groups = $derived.by(() => {
		const byKind = new Map<string, { name: string; icon: IconName; items: OutlineCandidate[] }>();
		for (const one of shown) {
			const [name, icon] = KINDS[kindOf(one)];
			if (!byKind.has(name)) byKind.set(name, { name, icon, items: [] });
			byKind.get(name)!.items.push(one);
		}
		return [...byKind.values()];
	});

	function choose(ref: string) {
		const one = links.find((candidate) => candidate.ref === ref);
		if (one) editor?.update(() => ops.$choose(one));
	}

	/** Words are only looked up: Enter is a new line and Tab a step in, until an arrow has gone into the list. */
	function menuTakes(event: KeyboardEvent): boolean {
		if (event.defaultPrevented) return true;
		if (!open || !shown.length || event.metaKey || event.ctrlKey || event.altKey) return false;
		if (event.key === 'Enter' || event.key === 'Tab') return !event.shiftKey && (typed?.suggests !== 'words' || !!paper.getAttribute('aria-activedescendant'));
		return ['ArrowUp', 'ArrowDown', 'Escape'].includes(event.key);
	}

	/* The line the cursor is on, and what can be done to it. */
	let current = $state<{ top: number; bottom: number; line: OutlineLine } | null>(null);
	let focused = $state(false);

	function follow() {
		current = editor?.getEditorState().read(() => {
			const line = ops.$cursorLine();
			const element = line && editor!.getElementByKey(line.getKey());
			return element ? { top: element.offsetTop, bottom: element.offsetTop + element.offsetHeight, line: nodes.$row(line!) } : null;
		}) ?? null;
	}

	/** Lines of words that a save made into drafts, as links to them. */
	export function link(made: OutlineCandidate[]) {
		if (made.length) editor?.update(() => ops.$linkMade(made), { discrete: true });
	}

	/** These titles are the ones their posts and drafts have now. */
	export function saved(titles: NewTitle[]) {
		if (titles.length) editor?.update(() => ops.$titled(titles), { discrete: true });
	}

	/** Where the cursor is, as a line's number and how far into it, for a document drawn again. */
	export function cursor(): { line: number; offset: number } | null {
		if (!editor || !paper.contains(document.activeElement)) return null;
		return editor.getEditorState().read(() => {
			const line = ops.$cursorLine();
			return line && { line: line.getIndexWithinParent(), offset: ops.$cursorOffset(line) };
		});
	}
	export function putCursor({ line, offset }: { line: number; offset: number }) {
		editor?.update(() => {
			const at = nodes.$lines()[line];
			if (at) ops.$putCursor(at, offset);
		});
		editor?.focus();
	}

	/** Puts a new series after the last, with these lines under it, its name to be typed. */
	export function add(lines: OutlineLine[] = []) {
		editor?.update(() => ops.$newSeries(lines));
		editor?.focus();
	}

	/** The series named so far; a name that turns up is that of one to bring in, once it is a link or the cursor has left it. */
	let named = new Set<string>();
	export function settle(typing = false) {
		if (!pull || !editor) return;
		const now = editor.getEditorState().read(() => ops.$namedSeries(typing));
		const fresh = now.filter((key) => !named.has(key) && pull(key).length);
		named = new Set(now);
		if (fresh.length) editor.update(() => ops.$bringIn(fresh, pull), typing ? {} : { discrete: true });
	}

	onMount(() => {
		const made = ops.createOutliner((error) => console.error('Series outliner:', error));
		editor = made;
		const stop = ops.registerOutliner(made, { headings: every ? (nest ? 'nested' : 'flat') : false, pool: () => links, menuTakes, about: () => about, ondescribe: (line) => write(made.getElementByKey(line.getKey())) });
		made.setRootElement(paper);
		ops.writeRows(made, lines);
		rename(lines);
		let written = JSON.stringify(ops.readRows(made));
		named = new Set(made.getEditorState().read(() => ops.$namedSeries(false)));
		const unlisten = made.registerUpdateListener(({ editorState }) => {
			empty = editorState.read(() => nodes.$lines().every((line) => !line.getTextContentSize() && !line.getLink()));
			follow();
			typed = editorState.read(suggest.$typed);
			const next = ops.readRows(made);
			const text = JSON.stringify(next);
			const changed = text !== written;
			if (changed) {
				written = text;
				rows = next;
				rename(next);
				onlines?.(next);
			}
			settle(true);
			// The menu, which hears of this change next, finds its list already made.
			flushSync();
		});
		adapter = suggest.suggestAdapter(made, paper);
		return () => {
			unlisten();
			stop();
			made.setRootElement(null);
		};
	});

	$effect(() => {
		void about;
		if (every) editor?.getEditorState().read(() => nodes.$drawSeries(editor!, about));
	});

	function details(element: HTMLElement | null) {
		const name = tagAt(element);
		if (name) ondetails?.(name, element!);
	}
	const tagAt = (element: HTMLElement | null) => (element && editor?.getEditorState().read(() => nodes.$tagOf(nodes.$lines()[elements().indexOf(element)]))) || '';

	/* A description written where it is drawn, under its series' name. The line keeps room for the field, which is no part of the document. */
	let writing = $state.raw<{ tag: string; element: HTMLElement; text: string } | null>(null);
	let field = $state<HTMLDivElement>();
	let place = $state({ top: 0, left: 0 });
	function write(element: HTMLElement | null): boolean {
		const name = describe && ondescribe ? tagAt(element) : '';
		if (!name) return false;
		if (writing) stopWriting();
		writing = { tag: name, element: element!, text: describe!(name) };
		return true;
	}
	function stopWriting() {
		const was = writing?.element;
		writing = null;
		was?.removeAttribute('data-writing');
		was?.style.removeProperty('--writing');
	}
	/** The cursor back at the end of the name. */
	function backToName() {
		const index = writing ? elements().indexOf(writing.element) : -1;
		stopWriting();
		editor?.update(() => void nodes.$lines()[index]?.selectEnd());
		editor?.focus();
	}
	$effect(() => {
		if (!writing || !field) return;
		const { element } = writing;
		const box = field;
		const fit = () => {
			element.setAttribute('data-writing', '');
			element.style.setProperty('--writing', `${box.offsetHeight}px`);
			const name = nameBox(element);
			const at = holder.getBoundingClientRect();
			// The name's box is its letters'; what is under it starts where its line ends.
			const line = parseFloat(getComputedStyle(element).lineHeight);
			const rows = Math.max(1, Math.round(name.height / line));
			place = { top: element.getBoundingClientRect().top - at.top + parseFloat(getComputedStyle(element).paddingBlockStart) + rows * line, left: element.getBoundingClientRect().left - at.left + parseFloat(getComputedStyle(element).paddingInlineStart) };
		};
		const watch = new ResizeObserver(fit);
		watch.observe(box);
		watch.observe(paper);
		const area = box.querySelector('textarea');
		area?.focus({ preventScroll: true });
		area?.setSelectionRange(area.value.length, area.value.length);
		return () => watch.disconnect();
	});
	function writeKeys(event: KeyboardEvent) {
		if (event.key !== 'Escape' && !(event.key === 'Enter' && event.shiftKey)) return;
		event.preventDefault();
		event.stopPropagation();
		backToName();
	}
	function nameBox(element: HTMLElement) {
		const name = document.createRange();
		name.selectNodeContents(element);
		return name.getBoundingClientRect();
	}
	/** The line whose description, or whose place among the tags, a press under its name is on. */
	function underName(event: MouseEvent): { element: HTMLElement; sits: boolean } | null {
		const element = (event.target as HTMLElement).closest<HTMLElement>('.outliner-heading[data-about]');
		if (!element) return null;
		if (event.clientY <= nameBox(element).bottom) return null;
		const { about = '', sits = '' } = element.dataset;
		if (!sits || about === sits) return { element, sits: !!sits };
		// The two are drawn as one text, so where the second begins is measured.
		const drawn = getComputedStyle(element, '::after');
		const probe = document.createElement('div');
		probe.style.cssText = `position:absolute;visibility:hidden;white-space:pre-line;width:${drawn.width};font:${drawn.font}`;
		probe.textContent = sits;
		holder.appendChild(probe);
		const height = probe.offsetHeight;
		probe.remove();
		return { element, sits: event.clientY > element.getBoundingClientRect().bottom - parseFloat(getComputedStyle(element).paddingBlockEnd) - height };
	}

	export function focus() {
		editor?.focus();
	}

	/* Dragging a line by its mark: up and down to order it, sideways to nest it. */
	interface Drag {
		id: number;
		range: Range;
		rows: OutlineLine[];
		depths: number[];
		x: number;
		y: number;
		/** Past the few pixels a press may wander. */
		going: boolean;
		spot: Spot | null;
		/** The line it would be combined with. */
		onto: number | null;
	}
	let drag = $state.raw<Drag | null>(null);
	let bar = $state<{ top: number; depth: number } | null>(null);

	const elements = () => [...paper.children] as HTMLElement[];
	/** The line whose mark is at a point: the space before its words. */
	function markAt(target: EventTarget | null, x: number): number {
		const element = (target as HTMLElement | null)?.closest?.<HTMLElement>('.outliner-line');
		if (!element || !paper.contains(element)) return -1;
		const box = element.getBoundingClientRect();
		const edge = box.left + parseFloat(getComputedStyle(element).paddingInlineStart);
		const room = parseFloat(getComputedStyle(paper).getPropertyValue('--mark-room')) * parseFloat(getComputedStyle(document.documentElement).fontSize);
		return x < edge && x >= edge - room ? elements().indexOf(element) : -1;
	}

	function press(event: PointerEvent) {
		if (event.button !== 0 || !editor) return;
		const index = markAt(event.target, event.clientX);
		if (index < 0) return;
		event.preventDefault();
		editor.getEditorState().read(() => {
			const rows = nodes.$lines().map(nodes.$row);
			const depths = rows.map((row) => row.depth);
			const chosen = ops.$selectedRange();
			// A mark among several selected lines drags them all.
			const range = chosen && chosen.to - chosen.from > 1 && index >= chosen.from && index < chosen.to ? chosen : carried(depths, index, index);
			drag = { id: event.pointerId, range, rows, depths, x: event.clientX, y: event.clientY, going: false, spot: null, onto: null };
		});
		paper.setPointerCapture(event.pointerId);
	}

	const free = (line: OutlineLine) => isDraftRef(line.ref) && !(locked && sameRef(line.ref) === sameRef(locked));
	/** Whether the line dragged, with what is under it, can be put onto the one at `index`. */
	function takes({ rows, range, depths }: Drag, index: number): boolean {
		const [from, into] = [rows[range.from], rows[index]];
		return !!oncombined && (index < range.from || index >= range.to) && free(from) && free(into) && sameRef(from.ref) !== sameRef(into.ref) && carried(depths, range.from, range.from).to === range.to;
	}

	function moveTo(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.id) return;
		if (!drag.going && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
		const all = elements();
		const place = dropPlace(all.map((element, index) => ({ key: String(index), top: element.getBoundingClientRect().top, bottom: element.getBoundingClientRect().bottom })), event.clientY, (key) => takes(drag!, Number(key)));
		const onto = 'onto' in place ? Number(place.onto) : null;
		const step = parseFloat(getComputedStyle(paper).getPropertyValue('--step')) * parseFloat(getComputedStyle(document.documentElement).fontSize);
		const from = drag.depths[drag.range.from];
		const steps = Math.round((event.clientX - drag.x) / step);
		const depth = isHeading(from) ? Math.min(-1, from - steps) : Math.max(0, from + steps);
		const spot = 'onto' in place ? null : spotFor(drag.depths, drag.range, place.index, depth, nest);
		drag = { ...drag, going: true, spot, onto };
		bar = spot && { top: spot.gap < all.length ? all[spot.gap].offsetTop : all[all.length - 1].offsetTop + all[all.length - 1].offsetHeight, depth: isHeading(spot.depth) ? levelOf(spot.depth) : spot.depth + levelOf(drag.depths.slice(0, spot.gap).findLast(isHeading) ?? -1) };
		all.forEach((element, index) => {
			element.classList.toggle('moving', index >= drag!.range.from && index < drag!.range.to);
			element.classList.toggle('onto', index === onto);
		});
		const edge = 64;
		if (event.clientY < edge) window.scrollBy(0, -12);
		else if (event.clientY > window.innerHeight - edge) window.scrollBy(0, 12);
	}

	function drop(event: PointerEvent, keep = true) {
		if (!drag || event.pointerId !== drag.id) return;
		const { range, rows, spot, onto, going } = drag;
		endDrag();
		if (onto !== null && keep) return ask(rows[range.from], rows[onto]);
		if (going && spot && keep) editor?.update(() => ops.$moveLines(range, spot));
	}
	function endDrag() {
		drag = null;
		bar = null;
		for (const element of elements()) element.classList.remove('moving', 'onto');
	}

	/* A draft dropped onto another. */
	let combining = $state<CombineDrafts>();
	let asked: [from: OutlineLine, into: OutlineLine] | undefined;
	function ask(from: OutlineLine, into: OutlineLine) {
		asked = [from, into];
		const item = ({ ref, title, href = '' }: OutlineLine): IndexItem => ({ key: ref, draftId: ref.slice(draftRef('').length), title, href, kind: /^\/new\/(\w+)/.exec(href)?.[1] ?? 'article', date: '' });
		// A title written here and not saved yet is the one it goes by.
		const unsaved = ({ title, named }: OutlineLine) => (named !== undefined && title !== named ? title : undefined);
		const [intoTitle, fromTitle] = [unsaved(into), unsaved(from)];
		void combining?.ask(item(from), item(into), { ...(intoTitle ? { intoTitle } : {}), ...(fromTitle ? { fromTitle } : {}) });
	}
	function combined(now: IndexItem, kept: boolean) {
		if (!asked || !editor) return;
		const [from, into] = asked;
		const named = from.named !== undefined || into.named !== undefined ? { named: now.title } : {};
		const change = { ...(kept ? {} : { from: from.ref }), into: into.ref, as: { ref: draftRef(now.draftId!), title: now.title, href: now.href, depth: 0, draft: true, ...named } };
		oncombined?.(change);
		ops.combine(editor, change);
	}

	/** A finger on a mark drags the line; anywhere else it scrolls the page. Only a listener that isn't passive can say so. */
	function marks(element: HTMLElement) {
		const hold = (event: TouchEvent) => {
			if (event.touches.length === 1 && markAt(event.target, event.touches[0].clientX) >= 0) event.preventDefault();
		};
		element.addEventListener('touchstart', hold, { passive: false });
		return () => element.removeEventListener('touchstart', hold);
	}

	function onclick(event: MouseEvent) {
		const under = underName(event);
		if (under) {
			if (under.sits || !write(under.element)) details(under.element);
			return;
		}
		if (!(event.metaKey || event.ctrlKey)) return;
		const element = (event.target as HTMLElement).closest('span')?.closest<HTMLElement>('.outliner-line[data-kind]');
		const index = element ? elements().indexOf(element) : -1;
		const href = index < 0 ? undefined : editor?.getEditorState().read(() => nodes.$linkOf(nodes.$lines()[index])?.href);
		if (!href) return;
		event.preventDefault();
		window.open(href, '_blank', 'noopener');
	}

	/** Tab is taken by the outline, so Escape is the keyboard's way out of it. It closes nothing around it. */
	function onkeydown(event: KeyboardEvent) {
		// Suggestions close on the Escape that reaches the document.
		if (event.key !== 'Escape' || (open && shown.length)) return;
		event.stopPropagation();
		if (drag) endDrag();
		else paper.blur();
	}

	/** A press on a tool leaves the cursor where it is. */
	const stay = (event: Event) => event.preventDefault();
</script>

<!--
	A series written as an outline, in one rich text field: each line links a post, a tag or a draft, or
	is words that become an article draft when the outline is saved. `[[` finds posts and drafts, `#` tags,
	and words find the drafts they match; writing in a post's or draft's title renames it; Tab nests, a line's mark drags it, onto another draft to
	combine the two, Option+arrows move it. With
	no `tag`, every series in one document, each under its name: Enter on an empty line at a series' end,
	`# ` or the button starts one, and with `nest` they sit in one another as the tags do. A series' name
	is its tag's, and writing in it renames that; the tag's description is written under it, where
	Shift+Enter goes and comes back from.
-->
<div class="outliner" class:small class:nest class:dragging={drag?.going} bind:this={holder} onfocusin={() => (focused = true)} onfocusout={(event) => (focused = holder.contains(event.relatedTarget as Node | null))}>
	<TriggerMenu editor={adapter} {triggers} bind:open autoHighlight={typed?.suggests !== 'words'} onSelect={(value, details) => { details.preventDefault(); choose(String(value)); }}>
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<div
			class="paper"
			class:empty
			contenteditable="true"
			role="textbox"
			tabindex="0"
			aria-multiline="true"
			aria-label={label}
			data-placeholder={every ? 'Series' : 'Outline'}
			spellcheck="true"
			bind:this={paper}
			onpointerdown={press}
			onpointermove={moveTo}
			onpointerup={drop}
			onpointercancel={(event) => drop(event, false)}
			{onclick}
			{onkeydown}
			{@attach marks}
		></div>
		<div class="visually-hidden"><TriggerMenuStatus /></div>
		<TriggerMenuContent class="choice-menu outliner-menu" align="start" sideOffset={4} collisionPadding={8}>
			<TriggerMenuList>
				{#each groups as group (group.name)}
					<TriggerMenuGroup>
						<TriggerMenuGroupLabel class="choice-menu-group">{group.name}</TriggerMenuGroupLabel>
						{#each group.items as one (one.ref)}
							<TriggerMenuItem class="choice-menu-item" value={one.ref} label={one.title}>
								<Icon name={group.icon} size={14} /><span class="outliner-menu-title">{one.title}</span>
							</TriggerMenuItem>
						{/each}
					</TriggerMenuGroup>
				{/each}
			</TriggerMenuList>
		</TriggerMenuContent>
	</TriggerMenu>
	{#if writing}
		{#key writing}
			<div class="writing" style:top="{place.top}px" style:left="{place.left}px" bind:this={field} onfocusout={() => { if (document.hasFocus()) stopWriting(); }}>
				<Textarea class="series-description" aria-label="Description of #{writing.tag}" placeholder="Description" autoResize rows={1} value={writing.text} oninput={(event: Event) => { if (writing) ondescribe?.(writing.tag, (event.currentTarget as HTMLTextAreaElement).value); }} onkeydown={writeKeys} />
			</div>
		{/key}
	{/if}
	{#if bar}<span class="bar" style:top="{bar.top}px" style:--depth={bar.depth}></span>{/if}
	{#if focused && current && !drag && !writing && !(open && shown.length) && (!isHeading(current.line.depth) || nest || (ondetails && tagOf(current.line)))}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="tools" style:--top="{current.top}px" style:--bottom="{current.bottom}px" onpointerdown={stay} onmousedown={stay}>
			{#if isHeading(current.line.depth) && ondetails && tagOf(current.line)}<Button variant="icon" size="sm" icon="pencil" label="Details" onclick={() => details(current && (elements().find((element) => element.offsetTop === current!.top) ?? null))} />{/if}
			{#if nest || !isHeading(current.line.depth)}<span class="touch">
				<Button variant="icon" size="sm" icon="outdent" label="Step out" disabled={current.line.depth === 0 || current.line.depth === -1} onclick={() => editor?.update(() => ops.$indent(-1, nest))} />
				<Button variant="icon" size="sm" icon="indent" label="Step in" onclick={() => editor?.update(() => ops.$indent(1, nest))} />
			</span>{/if}
			{#if current.line.ref && !isHeading(current.line.depth)}
				<Button variant="icon" size="sm" icon="link" label="Related" pressed={!!current.line.related} onclick={() => editor?.update(() => { const line = ops.$cursorLine(); if (line) ops.$relate(line); })} />
				{#if current.line.href}<Button variant="icon" size="sm" icon="arrow" label="Open" href={current.line.href} target="_blank" />{/if}
			{/if}
		</div>
	{/if}
	{#if oncombined}<CombineDrafts bind:this={combining} {csrf} sample={demo ? {} : undefined} oncombined={(item, _into, _from, kept) => combined(item, kept)} />{/if}
	{#if every && !small}<div class="new"><Button variant="quiet" size="sm" icon="plus" onclick={() => add()}>New series</Button></div>{/if}
</div>

<style>
	.new {
		margin-block-start: var(--space-2);
	}

	.outliner {
		--mark-room: 1.5rem;
		--step: 1.5rem;
		position: relative;
		max-width: var(--measure);
	}

	.paper {
		position: relative;
		box-sizing: border-box;
		min-height: 6rem;
		padding: var(--space-3);
		padding-inline-start: var(--space-2);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-sm);
		outline: none;
		color: var(--text-primary);
		line-height: var(--lh-snug);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.paper:focus {
		border-color: var(--text-primary);
	}

	.paper.empty::after {
		content: attr(data-placeholder);
		position: absolute;
		inset-block-start: calc(var(--space-3) + var(--space-1));
		inset-inline-start: calc(var(--space-2) + var(--mark-room));
		color: var(--text-muted);
		pointer-events: none;
	}

	.paper :global(.outliner-line) {
		position: relative;
		margin: 0;
		padding-block: var(--space-1);
		padding-inline-start: calc((var(--depth) + var(--level, 0)) * var(--step) + var(--mark-room));
	}

	/* The mark: a dot, filled for what there is and open for words that aren't a draft yet. */
	.paper :global(.outliner-line::before) {
		content: '';
		position: absolute;
		inset-block-start: calc(var(--space-1) + 0.5lh - 0.1875rem);
		inset-inline-start: calc((var(--depth) + var(--level, 0)) * var(--step) + var(--mark-room) / 2 - 0.1875rem);
		box-sizing: border-box;
		width: 0.375rem;
		height: 0.375rem;
		border: 1px solid var(--text-muted);
		border-radius: var(--radius-full);
		cursor: grab;
	}

	.paper :global(.outliner-line[data-kind]::before) {
		background: var(--text-muted);
	}

	/* The whole space before the words is the mark's, for the pointer and a finger. */
	.paper :global(.outliner-line::after) {
		content: '';
		position: absolute;
		inset-block: 0;
		inset-inline-start: calc((var(--depth) + var(--level, 0)) * var(--step));
		width: var(--mark-room);
		cursor: grab;
	}

	.paper :global(.outliner-line[data-related]::before) {
		border-radius: 0;
		background: none;
		border-width: 0 0 1px 1px;
	}

	.paper :global(.outliner-line:hover::before) {
		border-color: var(--text-primary);
	}

	.paper :global(.outliner-heading) {
		margin-block-start: var(--space-5);
		font-weight: var(--fw-semibold);
		font-size: var(--fs-lg);
	}

	/* A series' name shows its mark to a pointer on it. */
	@media (pointer: fine) {
		.paper :global(.outliner-heading:not(:hover)::before) {
			opacity: 0;
		}
	}

	.paper :global(.outliner-heading.unnamed::before) {
		content: 'New series';
		inset-block-start: var(--space-1);
		inset-inline-start: calc(var(--level, 0) * var(--step) + var(--mark-room));
		width: auto;
		height: auto;
		border: 0;
		opacity: 1;
		color: var(--text-muted);
		cursor: text;
		pointer-events: none;
	}

	/* What a series' tag says and where it sits: pressed to edit it, not text to write in. */
	.paper :global(.outliner-heading[data-about]::after) {
		content: attr(data-about);
		position: static;
		display: block;
		width: auto;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-weight: var(--fw-regular);
		white-space: pre-line;
		cursor: pointer;
	}

	.paper :global(.outliner-heading[data-about]:hover::after) {
		color: var(--text-secondary);
	}

	/* The description being written stands over the room its line keeps, with where the tag sits still under it. */
	.paper :global(.outliner-heading[data-writing]::after) {
		content: attr(data-sits);
		position: static;
		display: block;
		width: auto;
		margin-block-start: var(--writing);
	}

	.writing {
		position: absolute;
		inset-inline-end: var(--space-3);
	}

	.writing :global(.series-description) {
		box-sizing: border-box;
		display: block;
		width: 100%;
		min-height: 0;
		margin: 0;
		padding: 0;
		border: 0;
		outline: none;
		background: transparent;
		color: var(--text-primary);
		font: inherit;
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		resize: none;
		overflow: hidden;
	}

	.writing :global(.series-description::placeholder) {
		color: var(--text-muted);
		opacity: 1;
	}

	/* Beside something else: smaller steps and type, and the tools under the line, off its words. */
	.small {
		--mark-room: 1rem;
		--step: 1rem;
		font-size: var(--fs-sm);
	}

	.small .paper {
		min-height: 0;
		padding: var(--space-2);
		padding-inline-start: 0;
	}

	.small .paper :global(.outliner-heading) {
		margin-block-start: var(--space-3);
		font-size: var(--fs-sm);
	}

	.small .paper :global(.outliner-heading:first-child) {
		margin-block-start: 0;
	}

	.small .paper :global(.outliner-heading[data-about]::after) {
		font-size: var(--fs-xs);
	}

	.small .tools {
		inset-block-start: var(--bottom);
		border: 1px solid var(--border);
	}

	/* Nested, a tag that only holds series is quieter than they are. */
	.nest .paper :global(.outliner-heading.bare) {
		color: var(--text-muted);
		font-weight: var(--fw-regular);
	}

	.nest .paper :global(.outliner-heading.bare + .outliner-heading) {
		margin-block-start: var(--space-2);
	}

	.paper :global(.outliner-heading:first-child) {
		margin-block-start: 0;
	}

	.paper :global(.outliner-line[data-kind] span) {
		text-decoration: underline;
		text-decoration-color: var(--border-strong);
		text-underline-offset: 0.2em;
	}

	.paper :global(.outliner-heading[data-kind] span) {
		text-decoration: none;
	}

	.paper :global(.outliner-line[data-kind='draft'] span) {
		color: var(--text-muted);
		text-decoration-style: dotted;
	}

	/* A title rubbed out shows, in its place, the one there was. */
	.paper :global(.outliner-line[data-named]::after) {
		content: attr(data-named);
		inset-block-start: var(--space-1);
		inset-inline: calc((var(--depth) + var(--level, 0)) * var(--step) + var(--mark-room)) 0;
		width: auto;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--text-muted);
		cursor: text;
		pointer-events: none;
	}

	.paper :global(.moving) {
		opacity: 0.4;
	}

	.paper :global(.onto) {
		border-radius: var(--radius-sm);
		background: var(--accent);
	}

	.paper :global(.outliner-line.onto[data-kind] span) {
		color: var(--text-primary);
	}

	.dragging .paper,
	.dragging .paper :global(*) {
		cursor: grabbing;
		user-select: none;
	}

	.bar {
		position: absolute;
		inset-inline: calc(var(--space-2) + var(--depth) * var(--step) + var(--mark-room) / 2) var(--space-3);
		height: 2px;
		margin-block-start: -1px;
		border-radius: var(--radius-full);
		background: var(--text-primary);
		pointer-events: none;
	}

	.tools {
		position: absolute;
		inset-block-start: var(--top);
		inset-inline-end: var(--space-1);
		display: flex;
		border-radius: var(--radius-full);
		background: var(--bg-primary);
	}

	.touch {
		display: none;
	}

	@media (pointer: coarse) {
		.outliner {
			--mark-room: 2rem;
		}

		.touch {
			display: contents;
		}

		/* Under the line, out of the way of its words. */
		.tools {
			inset-block-start: var(--bottom);
			border: 1px solid var(--border);
		}
	}

	:global(.outliner-menu) {
		min-width: min(18rem, 90vw);
		max-width: min(28rem, 90vw);
	}

	.outliner-menu-title {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
