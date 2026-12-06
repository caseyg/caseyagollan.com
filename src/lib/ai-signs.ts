import type { AiLevel } from './authorship';

/** The safety colours a sign is made of (ANSI Z535), as the tokens in app.css. */
export const SIGN_COLORS = {
	green: 'var(--level-ai-none)',
	yellow: 'var(--level-ai-some)',
	orange: 'var(--level-ai-mostly)',
	red: 'var(--level-ai-slop)',
	blue: 'var(--sign-blue)',
	purple: 'var(--sign-purple)',
	black: 'var(--level-ai-cut)',
	white: 'white'
} as const;
export type SignColor = keyof typeof SIGN_COLORS;
export type SignShape = 'plate' | 'lozenge' | 'oval';

export interface Sign {
	/** The header's words. */
	word: string;
	/** The header's ground, round the plate. */
	frame: SignColor;
	/** The plate the words sit on. */
	plate: SignColor;
	/** The words' colour. */
	letters: SignColor;
	shape: SignShape;
	/** The sign's body, under or beside the header, where it has one. */
	body: SignColor;
}

/**
 * How each step of AI use is drawn as the header of a classic safety sign (Casey, 2026-12-06,
 * after OSHA's headers): Safety First's green, Caution's yellow on black, Warning's black
 * lozenge on orange, Danger's red oval on black.
 */
export const AI_SIGNS: Record<AiLevel, Sign> = {
	none: { word: 'No AI', frame: 'white', plate: 'green', letters: 'white', shape: 'plate', body: 'white' },
	some: { word: 'Some AI', frame: 'yellow', plate: 'black', letters: 'yellow', shape: 'plate', body: 'yellow' },
	mostly: { word: 'Mostly AI', frame: 'orange', plate: 'black', letters: 'orange', shape: 'lozenge', body: 'orange' },
	slop: { word: 'AI Slop', frame: 'black', plate: 'red', letters: 'white', shape: 'oval', body: 'white' }
};

/** Black reads on the light grounds, white on the rest. */
export const signInk = (ground: SignColor): SignColor => (ground === 'white' || ground === 'yellow' || ground === 'orange' ? 'black' : 'white');
