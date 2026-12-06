/**
 * The first words of a post's text, for a card that shows no more than a few lines of it:
 * plain words, with no Markdown or HTML marks. Pictures are left out whole, with their alt text
 * and captions, since a card can't show them and their words are not the post's.
 */
export function postPreview(content: string, maxLength = 280): string {
	const stripped = content
		// Figures, with their captions.
		.replace(/<figure[\s>][\s\S]*?<\/figure>/gi, ' ')
		// Markdown images, with their alt text; one that is a link's whole text takes the link with it.
		.replace(/\[\s*!\[(?:[^\]\\]|\\.)*\]\([^)]*\)\s*\]\([^)]*\)/g, ' ')
		.replace(/!\[(?:[^\]\\]|\\.)*\]\([^)]*\)/g, ' ')
		.replace(/<[^>]*>/g, '')
		.replace(/^#{1,6}\s+/gm, '')
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/(\*\*|__)(.*?)\1/g, '$2')
		.replace(/(\*|_)(.*?)\1/g, '$2')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
	return stripped.length <= maxLength ? stripped : stripped.slice(0, maxLength).trim() + '...';
}
