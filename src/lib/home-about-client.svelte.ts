import { cleanAbout, HOME_ABOUT_API, readDemoAbout, sameAbout, writeDemoAbout, type HomeAbout, type HomeAboutHtml } from './home-about';
import { demoRequested } from './home-text';
import { ownerHint } from './owner';

const REFUSED = 'That wasn’t saved. Try again in a moment.';
const INVALID = 'Each part needs some words, and every link a name and a web address.';

/**
 * The homepage's own words as the page shows them: what it was built with until the browser has
 * asked for what Casey last saved, and the pencils for the signed-in owner (or `?owner=demo` off
 * production, which keeps its copy in the browser).
 */
export function liveHomeAbout(built: () => HomeAbout, builtHtml: () => HomeAboutHtml) {
	// What was saved since the build, once the browser has asked.
	let newer = $state<{ about: HomeAbout; html: HomeAboutHtml } | null>(null);
	let mode = $state<'off' | 'owner' | 'demo'>('off');
	let csrf = '';
	const about = $derived(newer?.about ?? built());
	const html = $derived(newer?.html ?? builtHtml());

	/** Shows another copy; the Markdown renderer is fetched only when there is one to draw. */
	async function show(next: HomeAbout) {
		const { renderContent } = await import('./utils/renderContent');
		newer = { about: next, html: { currently: renderContent(next.currently), exploring: renderContent(next.exploring) } };
	}

	return {
		get about() { return about; },
		get html() { return html; },
		get editable() { return mode !== 'off'; },
		/** Asks for the saved copy and whether this is the owner. Call once, in the browser. */
		async load() {
			if (demoRequested()) {
				mode = 'demo';
				const kept = readDemoAbout();
				if (kept && !sameAbout(kept, built())) await show(kept);
				return;
			}
			try {
				const response = await fetch(ownerHint() ? `${HOME_ABOUT_API}?owner` : HOME_ABOUT_API, { credentials: 'same-origin' });
				if (!response.ok) return;
				const data = (await response.json()) as { about?: unknown; owner?: boolean; csrf?: string };
				const saved = cleanAbout(data.about);
				if (saved && !sameAbout(saved, built())) await show(saved);
				if (data.owner && data.csrf) {
					csrf = data.csrf;
					mode = 'owner';
				}
			} catch { /* What the build has stays. */ }
		},
		/** Keeps the parts given. Throws with what to tell the owner when it couldn't. */
		async save(patch: Partial<HomeAbout>) {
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
	};
}
