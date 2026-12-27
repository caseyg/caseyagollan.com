/**
 * The subscribe field takes an email address or a handle. A leading @ is how people write handles,
 * so what counts is an @ after the first character; without one it's a handle.
 */
export function isHandle(value: string): boolean {
	const typed = value.trim();
	return typed !== '' && !typed.replace(/^@/, '').includes('@');
}
