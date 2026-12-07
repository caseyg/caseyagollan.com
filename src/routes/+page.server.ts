import type { PageServerLoad } from './$types';
import { loadHome } from '$lib/server/home';

/**
 * The prerendered homepage's own words and newest posts (see loadHome).
 */
export const load: PageServerLoad = async ({ fetch }) => loadHome(fetch);
