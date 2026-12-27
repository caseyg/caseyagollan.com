import type { OutlineLine } from './tag-outline';

/**
 * What a tag page's header and its outline share while the owner edits: the header holds the one
 * editor for both, and the outline under it steps aside while that is open and shows what was saved.
 */
export class TagPageEdit {
	/** The editor is open: the outline is being arranged in it, so the page doesn't draw it a second time. */
	editing = $state(false);
	/** The outline as the owner last saved it here, until the rebuild carries it to the page. */
	outline = $state<OutlineLine[] | null>(null);
}
