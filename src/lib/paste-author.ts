import { pastedAddress } from './outline-edit';

/**
 * Whether a paste is worth asking about: a passage that could be somebody else's words. Not a word
 * or two, an address, a picture, or text from this editor or a post, which brings its marks along.
 */
export function asksAuthor(data: DataTransfer | null | undefined): boolean {
	const text = data?.getData('text/plain').trim() ?? '';
	if (!data || text.split(/\s+/).length < 4 || pastedAddress(text)) return false;
	return !data.getData('application/x-lexical-editor') && !/<ai[\s>]/i.test(text) && !/<ai[\s>]/i.test(data.getData('text/html'));
}
