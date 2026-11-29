/** How a new post's text is written: the composer's Format choice. */
export const POST_FORMATS = [
	{ value: 'markdown', label: 'Markdown' },
	{ value: 'text', label: 'Plain text' },
	{ value: 'html', label: 'HTML' }
] as const;

export type PostFormat = (typeof POST_FORMATS)[number]['value'];

/** The owner's choices for writing posts, set on /account under Posting. */
export interface PostingSettings {
	/** The format every new post starts in, whatever its type. */
	format: PostFormat;
}

export const DEFAULT_POSTING_SETTINGS: PostingSettings = { format: 'markdown' };

export const isPostFormat = (value: unknown): value is PostFormat => POST_FORMATS.some((format) => format.value === value);

/** Settings as stored or sent, with anything missing or unknown at its default. */
export function parsePostingSettings(value: unknown): PostingSettings {
	const format = value && typeof value === 'object' ? (value as { format?: unknown }).format : undefined;
	return { format: isPostFormat(format) ? format : DEFAULT_POSTING_SETTINGS.format };
}
