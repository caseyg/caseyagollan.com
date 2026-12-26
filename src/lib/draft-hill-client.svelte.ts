import { applyHillAction, demoHillItems, publicDots, type HillAction, type HillDot, type HillItem } from './draft-hill';
import { ownerHint } from './owner';

/**
 * Who is looking. `demo` lets the owner's controls be tried where there are no drafts to list,
 * such as branch previews (`?owner=demo`); its changes stay on the page.
 */
export type HillMode = 'visitor' | 'owner' | 'demo';

const demoRequested = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';
/** Moves from the arrow keys arrive one a press; only the place a dot rests at is saved. */
/** The visitor's view of the sample drafts, where there are no real ones to show (`?visitor=demo`). */
const demoVisitor = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('visitor') === 'demo';
const MOVE_SAVE_MS = 400;

/** The hill chart's live state for one page: loaded once, changed at once, saved behind. */
export class DraftHillSession {
	mode = $state<HillMode>('visitor');
	items = $state<HillItem[]>([]);
	dots = $state<HillDot[]>([]);
	loaded = $state(false);
	notice = $state('');
	#csrf = '';
	#canSave = false;
	#fetch: typeof fetch;
	#moves = new Map<string, ReturnType<typeof setTimeout>>();

	constructor(fetcher: typeof fetch = fetch) {
		this.#fetch = fetcher;
	}

	/** `fresh` lists the drafts from GitHub again, as after saving one. `demo` uses the sample drafts. `tag` narrows it to the drafts on that tag's outline. */
	async load(fresh = false, demo = false, tag?: string): Promise<void> {
		if (demo || demoRequested()) {
			this.mode = 'demo';
			this.items = demoHillItems();
			this.loaded = true;
			return;
		}
		if (demoVisitor()) {
			this.dots = publicDots(demoHillItems());
			this.loaded = true;
			return;
		}
		try {
			const query = new URLSearchParams();
			// The owner's answer is private; a different address keeps it apart from the cached public one.
			if (ownerHint()) query.set('owner', '');
			if (fresh) query.set('fresh', '1');
			if (tag) query.set('tag', tag);
			const response = await this.#fetch(`/api/drafts/hill${query.size ? `?${query}` : ''}`, { credentials: 'same-origin', ...(ownerHint() ? { cache: 'no-store' as const } : {}) });
			if (!response.ok) throw new Error(String(response.status));
			const data = (await response.json()) as { dots?: HillDot[]; owner?: boolean; canSave?: boolean; csrf?: string; items?: HillItem[]; error?: string };
			if (data.owner && data.csrf) {
				this.mode = 'owner';
				this.#csrf = data.csrf;
				this.#canSave = data.canSave !== false;
				this.items = Array.isArray(data.items) ? data.items : [];
				this.notice = data.error ?? '';
			} else {
				this.dots = Array.isArray(data.dots) ? data.dots : [];
			}
		} catch {
			// A page without its hill chart is still the page.
		}
		this.loaded = true;
	}

	/** What a visitor would see of the owner's hill. */
	get shownDots(): HillDot[] {
		return this.mode === 'visitor' ? this.dots : publicDots(this.items);
	}

	act(action: HillAction): void {
		if (this.mode === 'visitor') return;
		this.items = applyHillAction(this.items, action);
		if (this.mode === 'demo') return;
		if (action.action !== 'move') return void this.#save(action);
		clearTimeout(this.#moves.get(action.key));
		this.#moves.set(action.key, setTimeout(() => { this.#moves.delete(action.key); void this.#save(action); }, MOVE_SAVE_MS));
	}

	async #save(action: HillAction): Promise<void> {
		if (!this.#canSave) return void (this.notice = 'The hill chart can’t be saved here.');
		try {
			const response = await this.#fetch('/api/drafts/hill', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': this.#csrf }, body: JSON.stringify(action) });
			if (!response.ok) throw new Error(((await response.json().catch(() => ({}))) as { error?: string }).error ?? 'That change wasn’t saved.');
			this.notice = '';
		} catch (cause) {
			this.notice = cause instanceof Error && cause.message ? cause.message : 'That change wasn’t saved.';
		}
	}
}
