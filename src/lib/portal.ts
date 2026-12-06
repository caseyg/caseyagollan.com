/**
 * Moves an element to the end of the page for as long as it is mounted, so what it holds is not
 * styled or edited as part of where it was written, such as a menu written inside an editor's text.
 */
export function portal(element: HTMLElement): () => void {
	document.body.appendChild(element);
	return () => element.remove();
}
