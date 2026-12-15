/**
 * Automerge for the browser, loaded only when a draft on the drafts hub is opened: the slim build
 * with its WebAssembly fetched as a file of its own, so the composer's bundle doesn't carry it.
 */
import * as Automerge from '@automerge/automerge/slim';
import wasm from '@automerge/automerge/automerge.wasm?url';

export async function loadAutomerge() {
	if (!Automerge.isWasmInitialized()) await Automerge.initializeWasm(wasm);
	return Automerge;
}
