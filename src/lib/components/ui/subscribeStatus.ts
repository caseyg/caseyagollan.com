import type { SubscribeOutcome } from './SubscribeForm.svelte';

export type SubscribeStatus = Exclude<SubscribeOutcome['status'], 'redirect'> | 'confirmed';

/** How a signup went, as its page's address says it. */
export interface SubscribeAnswer {
	status: SubscribeStatus;
	/** The account a Standard.site follow was made from. */
	handle?: string;
}

const STATUSES: readonly SubscribeStatus[] = ['subscribed', 'confirmed', 'already', 'followed', 'following', 'invalid', 'unavailable', 'failed', 'follow-failed'];

/**
 * A follow on Standard.site, or a signup sent without JavaScript, comes back to its page as
 * `?subscribe=<status>` (with `as=<handle>` for a follow). Reads that answer once and takes it out
 * of the address, so a reload or a shared link doesn't repeat it.
 */
export function takeSubscribeStatus(): SubscribeAnswer | undefined {
	const url = new URL(location.href);
	const status = url.searchParams.get('subscribe') as SubscribeStatus | null;
	if (!status || !STATUSES.includes(status)) return undefined;
	const handle = url.searchParams.get('as') ?? undefined;
	url.searchParams.delete('subscribe');
	url.searchParams.delete('as');
	history.replaceState(history.state, '', url);
	return { status, ...(handle ? { handle } : {}) };
}
