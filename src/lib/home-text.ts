import DEFAULT from './data/home-text.md?raw';

/** The homepage's telescopic text as the repository has it: what shows until Casey saves another. */
export const DEFAULT_HOME_TEXT: string = DEFAULT;

/** Where the saved text is read and written. */
export const HOME_TEXT_API = '/api/home/text';

/** Where a picture for the text is kept: answers its address in `Location`. */
export const HOME_MEDIA_API = '/api/home/media';

/** The page that edits it. */
export const HOME_TEXT_EDIT = '/home/edit';

/** Where `?owner=demo` keeps its text, in the browser. */
const DEMO_KEY = 'home-text-demo';

export const demoRequested = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';

export function readDemoText(): string | null {
	try { return localStorage.getItem(DEMO_KEY); } catch { return null; }
}

export function writeDemoText(text: string): void {
	try { localStorage.setItem(DEMO_KEY, text); } catch { /* Kept on the page only. */ }
}
