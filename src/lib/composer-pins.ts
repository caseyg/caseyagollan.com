/**
 * Posts the owner keeps beside the composers to look at while writing, such as an example to follow
 * (`composer/ComposerSidebar`). Kept as their addresses, oldest pin first; what is shown of each is
 * read from the post itself.
 */
export const MAX_PINS = 20;

/** What is pinned until the owner first changes it: the post Casey asked to keep nearby (2026-12-27). */
export const DEFAULT_PINS: readonly string[] = ['/2026/12/17/how-i-am-writing-why-i-am-posting/'];

/** A pinned post as the sidebar draws it. */
export interface PinnedPost {
	href: string;
	title: string;
	/** How it begins, or its summary; left out when that is all the title says. */
	text?: string;
	photos?: { url: string; alt?: string }[];
}

/** The address a post is pinned by: its own path, from any address of it on this site. Empty for anything else. */
export function pinPath(value: unknown): string {
	if (typeof value !== 'string') return '';
	const path = value.trim().replace(/^https?:\/\/(?:www\.)?caseyagollan\.com(?=\/)/i, '');
	const found = /^\/\d{4}\/\d{2}\/\d{2}\/[^/\s?#<>]{1,200}(?=[/?#]|$)/.exec(path)?.[0];
	if (!found) return '';
	try {
		return `${decodeURI(found)}/`;
	} catch {
		return '';
	}
}

/** Pins as stored, made safe; the starting ones when nothing was ever stored. */
export function parsePins(value: unknown): string[] {
	const pins = value && typeof value === 'object' ? (value as { pins?: unknown }).pins : undefined;
	if (!Array.isArray(pins)) return [...DEFAULT_PINS];
	return [...new Set(pins.map(pinPath).filter(Boolean))].slice(0, MAX_PINS);
}

export const withPin = (pins: string[], path: string) => (pins.includes(path) ? pins : [...pins, path]);
export const withoutPin = (pins: string[], path: string) => pins.filter((pin) => pin !== path);
