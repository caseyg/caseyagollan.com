/**
 * What is left of the /chat threads (removed 2026-12-25): one Durable Object per thread held
 * its messages in SQLite. The class stays exported and bound so that storage is kept; deleting
 * it would need a `deleted_classes` migration, which erases every saved chat. It answers nothing.
 */
import { DurableObject } from 'cloudflare:workers';

export class ChatThread extends DurableObject {
	async fetch(): Promise<Response> {
		return new Response('Chat was removed from this site.', { status: 410 });
	}
}
