import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

/** The graph's editor was a page of its own here; the owner changes the graph on the homepage itself now. */
export const GET: RequestHandler = ({ url }) => {
	redirect(307, url.searchParams.get('owner') === 'demo' ? '/?owner=demo' : '/');
};
