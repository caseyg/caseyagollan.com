import REPOSITORY from './data/home-about.json';

/**
 * What the homepage says in Casey's own words, as Casey edits it there: the "About Casey" text
 * beside the graph (plain paragraphs, which the page then rewrites as topics are explored), the
 * Currently and Exploring sections (Markdown) and the h-card's bio and profile links, which the
 * whole site reads through `SITE_IDENTITY`.
 */
export interface HomeLink {
	label: string;
	/** Linked with `rel=me`. */
	href: string;
}

export interface HomeAbout {
	/** "About Casey": the text the bio beside the graph starts from. */
	intro: string;
	currently: string;
	exploring: string;
	bio: string;
	links: HomeLink[];
}

/** The sections as HTML, ready to show. */
export interface HomeAboutHtml {
	currently: string;
	exploring: string;
}

export const ABOUT_LIMITS = { intro: 1200, section: 16000, bio: 600, label: 40, links: 12 };

/** Where the saved copy is read and written. */
export const HOME_ABOUT_API = '/api/home/about';

/** The file a save commits to the content repository. */
export const HOME_ABOUT_PATH = 'pages/home/about.md';

const section = (value: unknown): string | null => {
	if (typeof value !== 'string') return null;
	// The file keeps each part under one of these headings, so none can hold one.
	const text = value.replace(/\r\n?/g, '\n').replace(/^##(?=[ \t]+(?:About Casey|Currently|Exploring)[ \t]*$)/gim, '###').trim();
	return text && text.length <= ABOUT_LIMITS.section ? text : null;
};

export function cleanLink(value: unknown): HomeLink | null {
	if (!value || typeof value !== 'object') return null;
	const { label, href } = value as Record<string, unknown>;
	if (typeof label !== 'string' || typeof href !== 'string') return null;
	const name = label.replace(/\s+/g, ' ').trim();
	if (!name || name.length > ABOUT_LIMITS.label) return null;
	try {
		const url = new URL(href.trim());
		return url.protocol === 'https:' || url.protocol === 'http:' ? { label: name, href: url.href } : null;
	} catch {
		return null;
	}
}

/** The parts, tidied, or null when any of them can't be shown as given. */
export function cleanAbout(value: unknown): HomeAbout | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Record<string, unknown>;
	// A copy saved before the text beside the graph could be edited has none: the repository's stands in.
	const intro = section(raw.intro === undefined ? REPOSITORY.intro : raw.intro)?.replace(/\n{3,}/g, '\n\n');
	const currently = section(raw.currently);
	const exploring = section(raw.exploring);
	const bio = typeof raw.bio === 'string' ? raw.bio.replace(/\s+/g, ' ').trim() : '';
	if (!intro || intro.length > ABOUT_LIMITS.intro || !currently || !exploring || !bio || bio.length > ABOUT_LIMITS.bio || !Array.isArray(raw.links) || raw.links.length > ABOUT_LIMITS.links) return null;
	const links: HomeLink[] = [];
	for (const entry of raw.links) {
		const link = cleanLink(entry);
		if (!link) return null;
		if (!links.some((kept) => kept.href === link.href)) links.push(link);
	}
	return { intro, currently, exploring, bio, links };
}

export const sameAbout = (a: HomeAbout, b: HomeAbout) => JSON.stringify(cleanAbout(a)) === JSON.stringify(cleanAbout(b));

/**
 * What a build starts from: the copy committed to the content repository when the build found one
 * (`__HOME_ABOUT__`, set in vite.config.ts), else this repository's.
 */
export const DEFAULT_HOME_ABOUT: HomeAbout =
	(typeof __HOME_ABOUT__ !== 'undefined' ? cleanAbout(__HOME_ABOUT__) : null) ?? (cleanAbout(REPOSITORY) as HomeAbout);

/** The "About Casey" text this repository starts from. */
export const REPOSITORY_INTRO: string = REPOSITORY.intro;

/** Where `?owner=demo` keeps its copy, in the browser. */
const DEMO_KEY = 'home-about-demo';

export function readDemoAbout(): HomeAbout | null {
	try { return cleanAbout(JSON.parse(localStorage.getItem(DEMO_KEY) ?? 'null')); } catch { return null; }
}

export function writeDemoAbout(about: HomeAbout): void {
	try { localStorage.setItem(DEMO_KEY, JSON.stringify(about)); } catch { /* Kept on the page only. */ }
}
