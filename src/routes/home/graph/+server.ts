import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { HOME_GRAPH_EDIT } from '$lib/home-graph';

export const prerender = false;

/** The graph's editor was a page of its own here; it is the homepage's graph itself now. */
export const GET: RequestHandler = ({ url }) => {
	redirect(307, url.searchParams.get('owner') === 'demo' ? `${HOME_GRAPH_EDIT}&owner=demo` : HOME_GRAPH_EDIT);
};
