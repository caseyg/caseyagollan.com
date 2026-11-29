<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import DeliverySettings from './DeliverySettings.svelte';
	import type { DeliveryState, QueuedDelivery } from '$lib/delivery-queue';
	import { DEFAULT_TEMPLATES as templates, type SyndicationTemplates } from '$lib/syndication-template';

	const now = Date.UTC(2026, 10, 29, 20);
	const later = <T,>(value: T) => () => new Promise<T>((resolve) => setTimeout(() => resolve(value), 300));
	const item = (id: string, title: string, extra: Partial<QueuedDelivery> = {}): QueuedDelivery => ({ id, url: `https://caseyagollan.com/2026/11/29/${id}/`, title, action: 'publish', networks: [], sent: [], links: 0, linksSent: 0, status: 'waiting', attempts: 0, nextAttemptAt: now, createdAt: now, ...extra });
	const queue = [
		item('a', '[buying cinnamon at the food coop] ummm which one is festive and which one murders you?', { networks: ['mastodon', 'bluesky'] }),
		item('b', 'Writing again', { links: 3, linksSent: 1, attempts: 4, nextAttemptAt: now + 8 * 60_000 }),
		item('c', 'Against disliteracy', { links: 1, status: 'failed', attempts: 20 })
	];
	/** A stand-in for the site: the same answers the endpoint gives, kept in the story. */
	function site(start: DeliveryState) {
		let state = structuredClone(start);
		return {
			load: later(state),
			change: async (change: { action: string; id?: string; templates?: SyndicationTemplates }) => {
				await new Promise((resolve) => setTimeout(resolve, 300));
				if (change.action === 'templates') state = { ...state, templates: change.templates! };
				else if (change.action === 'on') state = { ...state, on: true, backlog: null };
				else if (change.action === 'off') state = { ...state, on: false, backlog: { posts: 0, links: 0, copies: 0 } };
				else if (change.action === 'clear') state = { ...state, queue: [] };
				else if (change.action === 'remove') state = { ...state, queue: state.queue.filter((queued) => queued.id !== change.id) };
				else state = { ...state, queue: state.queue.map((queued) => (queued.id === change.id ? { ...queued, status: 'waiting' as const, attempts: 0 } : queued)) };
				return state;
			}
		};
	}

	const { Story } = defineMeta({ title: 'Site/Account/DeliverySettings', component: DeliverySettings, parameters: { docs: { story: { height: '420px' } } } });
</script>

<!-- Whether posts are sent as they are published, and what is waiting to go. -->
<Story name="On, with a queue" args={site({ on: true, queue, backlog: null, templates })} />

<!-- Turning this one on asks first: posts changed while it was off. -->
<Story name="Off, with a backlog" args={site({ on: false, queue: queue.slice(0, 1), backlog: { posts: 148, links: 371, copies: 2 }, templates })} />

<Story name="On, nothing waiting" args={site({ on: true, queue: [], backlog: null, templates })} />

<Story name="Could not be changed" args={{ load: later({ on: false, queue, backlog: { posts: 0, links: 0, copies: 0 }, templates }), change: later({ error: 'That didn’t go through. Try again in a moment.' }) }} />
