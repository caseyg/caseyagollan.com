<script lang="ts">
	import { onMount, type ComponentProps } from 'svelte';
	import { cleanAbout, HOME_ABOUT_API, readDemoAbout, sameAbout, writeDemoAbout, type HomeAbout as About, type HomeAboutHtml } from '$lib/home-about';
	import { demoRequested } from '$lib/home-text';
	import { ownerHint } from '$lib/owner';
	import HomeAbout from './HomeAbout.svelte';

	interface Props {
		/** The sections and h-card the page was built with. */
		about: About;
		html: HomeAboutHtml;
		/** Passed on to HomeAbout. */
		parts?: ComponentProps<typeof HomeAbout>['parts'];
		titles?: ComponentProps<typeof HomeAbout>['titles'];
		brief?: boolean;
		moreHref?: string;
	}

	let { about: built, html: builtHtml, ...rest }: Props = $props();

	// What was saved since the build, once the browser has asked.
	let newer = $state<{ about: About; html: HomeAboutHtml } | null>(null);
	const about = $derived(newer?.about ?? built);
	const html = $derived(newer?.html ?? builtHtml);
	let mode = $state<'off' | 'owner' | 'demo'>('off');
	let csrf = '';

	const REFUSED = 'That wasn’t saved. Try again in a moment.';
	const INVALID = 'Each section and the bio need some words, and every link a name and a web address.';

	/** Shows another copy; the Markdown renderer is fetched only when there is one to draw. */
	async function show(next: About) {
		const { renderContent } = await import('$lib/utils/renderContent');
		newer = { about: next, html: { currently: renderContent(next.currently), exploring: renderContent(next.exploring) } };
	}

	onMount(async () => {
		if (demoRequested()) {
			// The demo keeps its own copy in the browser, where sign-in is off.
			mode = 'demo';
			const kept = readDemoAbout();
			if (kept && !sameAbout(kept, built)) await show(kept);
			return;
		}
		try {
			const response = await fetch(ownerHint() ? `${HOME_ABOUT_API}?owner` : HOME_ABOUT_API, { credentials: 'same-origin' });
			if (!response.ok) return;
			const data = (await response.json()) as { about?: unknown; owner?: boolean; csrf?: string };
			const saved = cleanAbout(data.about);
			if (saved && !sameAbout(saved, built)) await show(saved);
			if (data.owner && data.csrf) {
				csrf = data.csrf;
				mode = 'owner';
			}
		} catch { /* What the build has stays. */ }
	});

	async function save(patch: Partial<About>) {
		if (mode === 'demo') {
			const next = cleanAbout({ ...about, ...patch });
			if (!next) throw new Error(INVALID);
			writeDemoAbout(next);
			await show(next);
			return;
		}
		let response: Response;
		try {
			response = await fetch(HOME_ABOUT_API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify(patch) });
		} catch {
			throw new Error(REFUSED);
		}
		const answer = (await response.json().catch(() => ({}))) as { about?: unknown; committed?: boolean | null; error?: string };
		const saved = response.ok ? cleanAbout(answer.about) : null;
		if (!saved) throw new Error(answer.error ?? REFUSED);
		await show(saved);
		// The editor stays open so Save can try the commit again.
		if (answer.committed === false) throw new Error('Saved to the site, but not to GitHub. Save again to retry.');
	}
</script>

<!-- HomeAbout with what Casey last saved, and its pencils for the signed-in owner (or `?owner=demo` off production). -->
<HomeAbout {about} {html} editable={mode !== 'off'} {save} {...rest} />
