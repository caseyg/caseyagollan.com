/**
 * Who the site belongs to, listed once. The representative h-card on the homepage,
 * the author h-card on every post, the `rel=me` head links and social cards all read it,
 * so a new profile only needs adding once: Casey edits the bio and profiles on the homepage, and
 * a build takes them from the content repository's copy (`DEFAULT_HOME_ABOUT`).
 */

import { DEFAULT_HOME_ABOUT } from './home-about';

export interface SiteProfile {
	/** Shown as the link text. */
	label: string;
	/** Linked with `rel=me`; it verifies where the profile links back to the site. */
	href: string;
}

export interface SiteIdentity {
	name: string;
	/** The canonical homepage: the h-card's `u-url` and `u-uid`. */
	url: string;
	/** Absolute, so parsers reading any page find the same photo. */
	photo: string;
	note: string;
	locality: string;
	profiles: SiteProfile[];
}

export const SITE_IDENTITY: SiteIdentity = {
	name: 'Casey Gollan',
	url: 'https://caseyagollan.com/',
	photo: 'https://caseyagollan.com/author-avatar.webp',
	// The bio and profiles are edited on the homepage; see home-about.ts.
	note: DEFAULT_HOME_ABOUT.bio,
	locality: 'New York City',
	profiles: DEFAULT_HOME_ABOUT.links
};

/**
 * The Mastodon profile as a fediverse handle (`@caseyg@social.coop`), read from the profile link
 * above. Posts name it in `fediverse:creator`, so Mastodon credits shared links to that account.
 */
export function fediverseHandle(identity: SiteIdentity = SITE_IDENTITY): string | undefined {
	const profile = mastodonProfile(identity);
	return profile && `@${profile.user}@${profile.host}`;
}

/**
 * The Mastodon profile, found by the shape of its address (`https://server/@user`) and never by
 * its label, which Casey writes freely (such as "🐘 Mastodon").
 */
export function mastodonProfile(identity: SiteIdentity = SITE_IDENTITY): { href: string; origin: string; host: string; user: string } | undefined {
	for (const { href } of identity.profiles) {
		let url: URL;
		try {
			url = new URL(href);
		} catch {
			continue;
		}
		const user = url.hostname !== 'bsky.app' ? url.pathname.match(/^\/@([\w.-]+)\/?$/)?.[1] : undefined;
		if (user) return { href, origin: url.origin, host: url.hostname, user };
	}
	return undefined;
}
