import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

/** The page was "Stats" until it became "Data"; its old addresses, with their `?year=`, lead to the new ones. */
export const GET: RequestHandler = ({ params, url }) => redirect(308, `/posts/data/${params.rest ? params.rest.replace(/\/+$/, '') : ''}${url.search}`);
