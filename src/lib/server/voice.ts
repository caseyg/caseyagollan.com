/**
 * The Worker's side of dictating into the chat (`src/lib/voice.ts` has the rules).
 *
 * Listening: the owner's browser opens a WebSocket and sends its microphone as raw 16-bit PCM;
 * the Worker hands that socket to a Workers AI speech model, which answers on it with what it
 * hears, as it hears it. Deepgram's Flux is the default because it marks the end of a turn of
 * speech, which is where a pause sends the message. No audio is kept anywhere.
 *
 * Refining: one small completion about a finished passage (fix what was misheard), answered by
 * whichever of the chat's providers can answer here.
 */
import { VOICE_MODEL, parseRefine, readable, refinePrompt, type VoiceRefineAnswer, type VoiceRefineRequest } from '../voice';
import { CHAT_PROVIDERS } from '../chat-models';
import { chatModels, type ChatModelEnv } from './chat/provider';

export interface VoiceEnv extends ChatModelEnv {
	AI?: { run(model: string, input: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown> };
	/** Another Workers AI realtime speech model, such as `@cf/deepgram/nova-3` for languages Flux doesn't hear. */
	VOICE_MODEL?: string;
	/** The model that corrects passages, as the Model menu names it (`anthropic:claude-haiku-5-5`); the chat's own otherwise. */
	VOICE_TEXT_MODEL?: string;
}

const refuse = (status: number, message: string) => new Response(message, { status, headers: { 'cache-control': 'no-store' } });

function sameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	try {
		return !!origin && new URL(origin).host === new URL(request.url).host;
	} catch {
		return false;
	}
}

/** What each model is asked for: 16-bit PCM at the browser's rate, words as they come, and pauses marked. */
export function listenOptions(model: string, rate: number): Record<string, string> {
	const audio = { encoding: 'linear16', sample_rate: String(rate) };
	// Flux ends a turn when it is fairly sure the speaker is done, or after this much quiet. Before
	// that, when it is half sure, it says so (EagerEndOfTurn), which gives a model a head start.
	if (model.endsWith('/flux')) return { ...audio, eager_eot_threshold: '0.5', eot_threshold: '0.7', eot_timeout_ms: '3000' };
	return { ...audio, interim_results: 'true', smart_format: 'true', punctuate: 'true', endpointing: '800', utterance_end_ms: '1500', vad_events: 'true' };
}

/**
 * `GET /api/voice/listen` as a WebSocket, from the site's own pages, for the signed-in
 * owner only (`owner` is the Worker's own check of the passkey session). Answers with the
 * model's socket, so audio goes up and transcripts come down without passing through any code here.
 */
export async function voiceListen(request: Request, env: VoiceEnv, owner: () => Promise<boolean>): Promise<Response> {
	if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return refuse(426, 'Dictation listens over a WebSocket.');
	if (!sameOrigin(request)) return refuse(403, 'Forbidden');
	if (!(await owner().catch(() => false))) return refuse(403, 'Only the owner can dictate here.');
	if (!env.AI) return refuse(503, 'No speech model here.');
	const asked = Number(new URL(request.url).searchParams.get('rate'));
	const rate = Number.isFinite(asked) && asked >= 8000 && asked <= 48000 ? Math.round(asked) : 16000;
	const model = env.VOICE_MODEL || VOICE_MODEL;
	try {
		const answer = await env.AI.run(model, listenOptions(model, rate), { websocket: true });
		return answer instanceof Response && answer.status < 400 ? answer : refuse(502, 'The speech model didn’t open.');
	} catch (error) {
		console.error(JSON.stringify({ event: 'voice_listen_failed', model, error: String((error as Error)?.message ?? error).slice(0, 200) }));
		return refuse(502, 'The speech model didn’t open.');
	}
}

/** The fast model dictation prefers (Casey chose it, 2026-11-28). */
export const VOICE_FAST_MODEL = 'cerebras:qwen-3.8-27b';

/** The model that answers: `VOICE_TEXT_MODEL` if it can answer here, else the fast one, else the chat's own, else any provider with a key. */
export function fastTextModel(env: ChatModelEnv & Pick<VoiceEnv, 'VOICE_TEXT_MODEL'>) {
	const chat = chatModels(env);
	const keyed = (provider: string) => !!env[CHAT_PROVIDERS.find((one) => one.id === provider)?.secret ?? 'INFERENCE_COOP_API_KEY'];
	const refs = [chat.resolve(env.VOICE_TEXT_MODEL), chat.resolve(VOICE_FAST_MODEL), chat.model, chat.resolve(chat.options[0]?.key)];
	const ref = refs.find((one) => one && keyed(one.provider));
	const model = ref && chat.models.getModel(ref.provider, ref.id);
	return model ? { models: chat.models, model } : undefined;
}

export const canRefine = (env: VoiceEnv) => !!fastTextModel(env);

/** A finished passage, corrected by a model; `null` when no model can answer here. Throws when one fails. */
export async function refineSpeech(env: VoiceEnv, request: VoiceRefineRequest, signal?: AbortSignal): Promise<VoiceRefineAnswer | null> {
	const found = fastTextModel(env);
	if (!found) return null;
	const { system, user } = refinePrompt(request);
	const began = Date.now();
	const ask = async () => {
		const reply = await found.models.completeSimple(
			found.model,
			{ systemPrompt: system, messages: [{ role: 'user', content: user, timestamp: Date.now() }] },
			// The passage comes back whole, so the answer is about as long as the passage; `low` keeps a thinking model brief.
			{ maxTokens: 2000, reasoning: 'low', signal: signal ?? AbortSignal.timeout(20_000) }
		);
		if (reply.stopReason === 'error' || reply.stopReason === 'aborted') throw new Error(reply.errorMessage || 'The model stopped with an error');
		return reply;
	};
	const said = (one: Awaited<ReturnType<typeof ask>>) => one.content.flatMap((part) => (part.type === 'text' ? [part.text] : [])).join('');
	let reply = await ask();
	// An answer that can't be read (cut off at its limit, or not JSON) is asked for once more: a fast model's slip is rarely repeated.
	const retried = !readable(said(reply));
	if (retried) reply = await ask();
	const text = said(reply);
	const answer = parseRefine(text, request);
	const used = reply.usage as { input?: number; output?: number; cacheRead?: number } | undefined;
	// One line per answer (`voice_refine`): how long it took and whether the correction was kept.
	console.log(JSON.stringify({ event: 'voice_refine', ms: Date.now() - began, model: `${found.model.provider}:${found.model.id}`, tokens_in: (used?.input ?? 0) + (used?.cacheRead ?? 0), tokens_out: used?.output ?? 0, kept: answer.text !== request.text, ...(retried ? { retried: true } : {}) }));
	return answer;
}
