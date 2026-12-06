import type { VoiceRefineAnswer, VoiceRefineRequest } from '$lib/voice';
import type { VoiceSource } from '$lib/voice-source';

/** What a chat story's dictation "hears": a message, then a follow-up. */
export const ASKED = [
	'so um which books about cooperatives are in the library',
	'and list the ones from this year'
];

/** A source that speaks passages instead of listening, for stories and browser tests. */
export function scriptedSource(passages: string[] = ASKED, pace = 90): VoiceSource {
	return {
		name: 'script',
		async start(listener) {
			let stopped = false;
			void (async () => {
				const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
				for (const passage of passages) {
					const words = passage.split(' ');
					for (let count = 1; count <= words.length && !stopped; count++) {
						listener.onevent({ type: 'partial', text: words.slice(0, count).join(' ') });
						listener.onlevel?.(0.3 + 0.5 * Math.abs(Math.sin(count)));
						await wait(pace);
					}
					if (stopped) return;
					listener.onevent({ type: 'final', text: passage });
					listener.onevent({ type: 'break' });
					listener.onlevel?.(0.05);
					await wait(pace * 6);
				}
				if (!stopped) listener.onend();
			})();
			return () => { stopped = true; };
		}
	};
}

/** A stand-in for the model: tidies the stories' passages. */
export async function scriptedRefine(request: VoiceRefineRequest): Promise<VoiceRefineAnswer> {
	await new Promise((resolve) => setTimeout(resolve, 900));
	const tidy = request.text.replace(/\b(um|uh)\s+/g, '').replace(/^(and|so)\s+/, '');
	return { text: `${tidy.charAt(0).toUpperCase()}${tidy.slice(1)}.` };
}
