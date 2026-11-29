import type { OutboxJob } from './outbox';
import type { QueuedDelivery } from '../../delivery-queue';

/** A queued job as /account lists it: no post text beyond a name, no targets, no errors. */
export function queued(job: OutboxJob): QueuedDelivery {
	const { event, progress } = job;
	const text = event.title?.trim() || event.text.trim() || new URL(event.source).pathname;
	return {
		id: job.id, url: event.source, title: text.length > 90 ? `${text.slice(0, 89).trimEnd()}…` : text, action: event.action,
		networks: event.syndicateTo, sent: event.syndicateTo.filter((network) => !!progress.syndication[network]),
		links: event.targets.length, linksSent: event.targets.filter((target) => progress.webmentions.includes(target) || !!progress.webmentionFailures?.[target]).length,
		status: job.status === 'failed' ? 'failed' : job.status === 'running' ? 'sending' : 'waiting',
		attempts: job.attempts, nextAttemptAt: job.nextAttemptAt, createdAt: job.createdAt
	};
}
