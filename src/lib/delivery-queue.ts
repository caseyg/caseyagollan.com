import type { SyndicationTemplates } from './syndication-template';

/** Automatic sending as /account shows it: the switch, the queue, and what built up while it was off. */
export type DeliveryNetwork = 'mastodon' | 'bluesky';

export interface QueuedDelivery {
	id: string;
	/** The post's address and a name for it: its title, or the start of its text. */
	url: string;
	title: string;
	/** `remove` tells the linked pages that the post is gone. */
	action: 'publish' | 'remove';
	networks: DeliveryNetwork[];
	/** The networks its copy has already reached. */
	sent: DeliveryNetwork[];
	/** Pages it links to, each owed a Webmention, and how many have had theirs. */
	links: number;
	linksSent: number;
	status: 'waiting' | 'sending' | 'failed';
	attempts: number;
	nextAttemptAt: number;
	createdAt: number;
}

/** Posts changed while sending was off that are not in the queue, and what they would send. */
export interface DeliveryBacklog { posts: number; links: number; copies: number }

export interface DeliveryState {
	on: boolean;
	/** How each network's copy is written when none was reviewed. */
	templates: SyndicationTemplates;
	queue: QueuedDelivery[];
	/** Counted only while sending is off; null when it couldn't be counted. */
	backlog: DeliveryBacklog | null;
}

const NETWORK_NAMES: Record<DeliveryNetwork, string> = { mastodon: 'Mastodon', bluesky: 'Bluesky' };
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** One line on a queued post: what is still to be sent, and how the sending is going. */
export function deliveryDetail(item: QueuedDelivery, time: (at: number) => string = clock): string {
	const networks = item.networks.filter((network) => !item.sent.includes(network)).map((network) => NETWORK_NAMES[network]);
	const links = Math.max(item.links - item.linksSent, 0);
	const what = [...(item.action === 'remove' ? ['Removal'] : []), ...networks, ...(links ? [count(links, 'Webmention')] : [])];
	const how = item.status === 'sending' ? 'Sending'
		: item.status === 'failed' ? `Couldn’t be sent after ${count(item.attempts, 'try', 'tries')}`
		: item.attempts ? `Tried ${count(item.attempts, 'time')}, next at ${time(item.nextAttemptAt)}`
		: 'Waiting';
	return [what.join(', '), how].filter(Boolean).join(' · ');
}

function clock(at: number): string {
	return new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

/** What turning sending on would send beyond the queue, as the question asked before it. */
export function backlogLine(backlog: DeliveryBacklog): string {
	const sends = [...(backlog.links ? [count(backlog.links, 'Webmention')] : []), ...(backlog.copies ? [count(backlog.copies, 'social copy', 'social copies')] : [])];
	return `${count(backlog.posts, 'post')} changed while sending was off${sends.length ? `, with ${sends.join(' and ')} to send` : ''}.`;
}
