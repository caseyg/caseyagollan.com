/** What a form on the page holds now, as the name and value pairs a submit would send (files left out). */
export function formEntries(id: string): [string, string][] {
	const form = document.getElementById(id);
	return form instanceof HTMLFormElement ? [...new FormData(form)].filter((entry): entry is [string, string] => typeof entry[1] === 'string') : [];
}

/**
 * Posts names and values as an ordinary form, to `action` or the page's own address. The page that
 * answers replaces this one, so the promise never settles: a dialog waiting on it stays as it is.
 * Unlike pressing a form's button this runs no field checks, so a half-filled form can be sent.
 */
export function postEntries(entries: [string, string][], action?: string): Promise<never> {
	const form = document.createElement('form');
	form.method = 'POST';
	if (action) form.action = action;
	form.hidden = true;
	for (const [name, value] of entries) {
		const input = document.createElement('input');
		input.type = 'hidden'; input.name = name; input.value = value;
		form.appendChild(input);
	}
	document.body.appendChild(form);
	form.submit();
	return new Promise(() => {});
}
