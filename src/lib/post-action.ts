import { deserialize } from '$app/forms';
import type { ActionResult } from '@sveltejs/kit';

/**
 * Sends names and values to a form action and answers with what the action said, leaving the page
 * as it is: nothing is reloaded, so the cursor and the scroll stay where they were. A send that
 * never arrived, or an answer that can't be read, is an `error`.
 */
export async function postAction<Success extends Record<string, unknown> = Record<string, unknown>, Failure extends Record<string, unknown> = Record<string, unknown>>(
	entries: [string, string][], action: string = window.location.href
): Promise<ActionResult<Success, Failure>> {
	try {
		const response = await fetch(action, { method: 'POST', body: new URLSearchParams(entries), credentials: 'same-origin', headers: { accept: 'application/json', 'x-sveltekit-action': 'true' } });
		return deserialize(await response.text()) as ActionResult<Success, Failure>;
	} catch (cause) {
		return { type: 'error', error: cause };
	}
}
