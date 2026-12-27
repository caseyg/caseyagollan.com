import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

/** The data pages live under the posts; `/data/` and `/data/people` lead there. */
export const GET: RequestHandler = ({ params, url }) => redirect(308, `/posts/data/${params.rest ? params.rest.replace(/\/+$/, '') : ''}${url.search}`);
