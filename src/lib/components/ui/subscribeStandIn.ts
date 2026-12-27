import { isHandle } from '$lib/subscribe-address';
import type { SubscribeOutcome } from './SubscribeForm.svelte';

export const answerAfter = (outcome: SubscribeOutcome, ms = 600) => () => new Promise<SubscribeOutcome>((resolve) => setTimeout(() => resolve(outcome), ms));

/** For stories: answers as the server would, without leaving for a handle's sign-in page. */
export const subscribeStandIn = (address: string) => answerAfter(isHandle(address) ? { ok: true, status: 'followed', handle: address.replace(/^@/, '') } : { ok: true, status: 'subscribed' })();
