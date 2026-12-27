import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

/** The page was "Stats" at `/stats/`, then `/posts/stats/`, and is "Data" now; the oldest addresses lead there too. */
export const GET: RequestHandler = ({ params, url }) => redirect(308, `/posts/data/${params.rest ? params.rest.replace(/\/+$/, '') : ''}${url.search}`);
