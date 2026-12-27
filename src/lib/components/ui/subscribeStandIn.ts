import type { Actor } from '$lib/actor-search';
import { isHandle } from '$lib/subscribe-address';
import type { SubscribeOutcome } from './SubscribeForm.svelte';

export const answerAfter = (outcome: SubscribeOutcome, ms = 600) => () => new Promise<SubscribeOutcome>((resolve) => setTimeout(() => resolve(outcome), ms));

/** For stories: answers as the server would, without leaving for a handle's sign-in page. */
export const subscribeStandIn = (address: string) => answerAfter(isHandle(address) ? { ok: true, status: 'followed', handle: address.replace(/^@/, '') } : { ok: true, status: 'subscribed' })();

const ACTORS: Actor[] = [
	{ handle: 'reader.bsky.social', name: 'A Reader' },
	{ handle: 'reading-room.example.com', name: 'The Reading Room at the End of a Very Long Corridor' },
	{ handle: 'realhandle.example.com' }
];

export const actorsStandIn = async (query: string) => ACTORS.filter((actor) => actor.handle.startsWith(query.toLowerCase()));
