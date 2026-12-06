/**
 * A voice note kept as a chat. Voice notes were taken on tables, which now live at
 * sandtable.place; the chats they left stay readable here. Each passage is a message of what was
 * said, answered by what was made of it (a note written, an arrow drawn, nothing).
 *
 * Pure, so the Worker and the tests share it.
 */
import { VOICE_TOOL, type ChatAuthor, type ChatMessage, type ChatToolUse } from './chat';

/** One thing a passage came to. */
export interface VoiceStep {
	label: string;
	/** The words written on the table, where a note was. */
	wrote?: string;
	failed?: boolean;
}

/** A passage of a voice note: what was heard, and what was made of it. */
export interface VoiceTurn {
	/** Unique in its thread: the voice note's name and the passage's number. */
	id: string;
	at: number;
	heard: string;
	steps: VoiceStep[];
	/** Who said it, when it wasn't Casey: a guest on a call at the table, by the name they went by there. */
	by?: string;
}

/** A turn as the chat shows it: Casey's message, and a reply that is only its steps. */
export function voiceMessages(turn: VoiceTurn, author: ChatAuthor): ChatMessage[] {
	// A guest's words are set down under their name; the thread itself stays Casey's.
	const said: ChatMessage = { id: `v-${turn.id}`, role: 'user', content: turn.by ? `${turn.by}: ${turn.heard}` : turn.heard, author, status: 'done', createdAt: turn.at };
	if (!turn.steps.length) return [said];
	const tools: ChatToolUse[] = turn.steps.map((step) => ({ tool: VOICE_TOOL, label: step.label, status: step.failed ? 'failed' : 'done', at: 0, ...(step.wrote ? { response: step.wrote } : {}) }));
	return [said, { id: `r-v-${turn.id}`, role: 'assistant', content: '', tools, status: 'done', createdAt: turn.at + 1 }];
}

/**
 * Messages kept apart from the assistant's transcript (a voice note's), set among its messages by
 * when they happened: each goes before the first message newer than it.
 */
export function mergeByTime(messages: readonly ChatMessage[], extra: readonly ChatMessage[]): ChatMessage[] {
	if (!extra.length) return [...messages];
	const merged = [...messages];
	let from = 0;
	for (const message of extra) {
		let at = merged.length;
		for (let index = from; index < merged.length; index++) if (merged[index].createdAt > message.createdAt) { at = index; break; }
		merged.splice(at, 0, message);
		from = at + 1;
	}
	return merged;
}

/**
 * What the assistant is told of a voice note when Casey writes in its chat: it took no part in
 * it, so the passages come as an account before the message, the newest ones when there are many.
 */
export function voiceBrief(turns: readonly VoiceTurn[]): string {
	if (!turns.length) return '';
	const shown = turns.slice(-30);
	const lines = shown.map((turn) => `- ${turn.by ? `${turn.by} (a guest on a call with Casey) said` : 'Casey said'}: “${turn.heard.slice(0, 400)}” → ${turn.steps.map((step) => `${step.label}${step.wrote ? `: “${step.wrote.slice(0, 300)}”` : ''}`).join('; ') || 'nothing done'}`);
	return [
		`Before this message Casey took a voice note on a table (tables have since moved to sandtable.place): speaking aloud, with the site writing notes on the table and carrying out spoken commands. You took no part in it. What was said and what was made of it${turns.length > shown.length ? ` (the last ${shown.length} of ${turns.length} passages)` : ''}:`,
		...lines
	].join('\n');
}
