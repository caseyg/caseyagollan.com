import { composerDraftKey, contentDraftKey, mergeDrafts, parseItems, type HillDraft, type HillItem } from '../draft-hill';
import type { DraftSummary } from './publishing/composer';
import type { ContentDraft } from './publishing/content-drafts';

/*
 * Under `private/` in the publishing-state bucket: the file holds every draft's title and edit
 * address, hidden ones included. Visitors only ever get `publicDots` of it, through the API.
 */
const KEY = 'private/drafts/hill.json';
/** GitHub's code search allows few requests a minute, so the drafts are listed again only this often. */
export const HILL_FRESH_MS = 2 * 60 * 1000;

export interface HillFile {
	items: HillItem[];
	/** When the drafts were last listed from GitHub, as epoch milliseconds. */
	listed: number;
}

export async function readHill(bucket: R2Bucket | undefined): Promise<HillFile> {
	if (!bucket) return { items: [], listed: 0 };
	try {
		const object = await bucket.get(KEY);
		if (!object) return { items: [], listed: 0 };
		const file = (await object.json()) as Partial<HillFile> | null;
		return { items: parseItems(file?.items), listed: typeof file?.listed === 'number' ? file.listed : 0 };
	} catch (cause) {
		console.error('Draft hill read error:', cause);
		return { items: [], listed: 0 };
	}
}

export async function writeHill(bucket: R2Bucket, file: HillFile): Promise<void> {
	await bucket.put(KEY, JSON.stringify(file), { httpMetadata: { contentType: 'application/json' } });
}

export const composerHillDraft = (draft: DraftSummary): HillDraft => ({ key: composerDraftKey(draft.id), title: draft.title, href: `/new/${draft.kind}/?draft=${encodeURIComponent(draft.id)}` });
export const contentHillDraft = (draft: ContentDraft): HillDraft => ({ key: contentDraftKey(draft.path), title: draft.title, href: `${draft.path}edit/${draft.pull ? `?pr=${draft.pull.number}` : ''}` });

export interface DraftSources {
	/** Composer drafts, from the private drafts repository. Left out where that is not configured. */
	composer?: () => Promise<DraftSummary[]>;
	/** Posts marked draft in the content repository and on its pull requests. */
	content?: () => Promise<{ drafts: ContentDraft[]; error?: string }>;
}

/**
 * The hill with its drafts listed again from GitHub. A source that fails keeps what was known
 * of it, and nothing leaves the hill until a listing answers in full.
 */
export async function refreshHill(file: HillFile, sources: DraftSources, now = Date.now()): Promise<{ file: HillFile; error?: string }> {
	const [composer, content] = await Promise.allSettled([sources.composer?.() ?? Promise.resolve([]), sources.content?.() ?? Promise.resolve<{ drafts: ContentDraft[]; error?: string }>({ drafts: [] })]);
	const drafts = [
		...(composer.status === 'fulfilled' ? composer.value.map(composerHillDraft) : []),
		...(content.status === 'fulfilled' ? content.value.drafts.map(contentHillDraft) : [])
	];
	const contentError = content.status === 'fulfilled' ? content.value.error : 'Drafts in the content repository could not be loaded.';
	const error = composer.status === 'rejected' ? 'Composer drafts could not be loaded.' : contentError;
	return { file: { items: mergeDrafts(file.items, drafts, !error), listed: error ? file.listed : now }, ...(error ? { error } : {}) };
}
