<script lang="ts">
	import PartySocket from 'partysocket';
	import { ROOM_PARTY, tableRoom, VIEW_INTERVAL_MS, type ClientMessage, type ServerMessage } from '$lib/presence';
	import { followable, here } from '$lib/here.svelte';
	import PresenceButton from './PresenceButton.svelte';

	interface Props {
		/** The table this page shows. */
		table: string;
	}

	let { table }: Props = $props();

	let connected = $state(false);
	let socket: PartySocket | null = null;
	let lastView = 0;
	let pendingView: ReturnType<typeof setTimeout> | undefined;

	/** Everyone else on the table, kept where the page itself can read it (`$lib/here`). */
	const others = $derived(Object.keys(here.others).length);
	/** The others whose view can be followed. */
	const people = $derived(here.follow ? followable(here.others, here.following) : []);

	function gone() {
		connected = false;
		here.self = '';
		here.others = {};
	}

	// One connection for as long as the table's page is open.
	$effect(() => {
		const ws = new PartySocket({ host: location.host, party: ROOM_PARTY, room: encodeURIComponent(tableRoom(table)) });
		socket = ws;
		ws.addEventListener('open', () => {
			connected = true;
			sendView(true);
		});
		ws.addEventListener('close', gone);
		ws.addEventListener('message', (event) => receive(event.data));
		return () => {
			ws.close();
			if (socket === ws) socket = null;
			gone();
			clearTimeout(pendingView);
		};
	});

	function receive(data: unknown) {
		if (typeof data !== 'string') return;
		let message: ServerMessage;
		try {
			message = JSON.parse(data);
		} catch {
			return;
		}
		if (message.type === 'sync') {
			here.self = message.self;
			here.others = message.cursors;
		} else if (message.type === 'update') {
			here.others[message.id] = message.cursor;
		} else if (message.type === 'remove') {
			delete here.others[message.id];
		}
	}

	function send(message: ClientMessage) {
		if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
	}

	/** Sends what this page sees of its table, at most every `VIEW_INTERVAL_MS`, always ending on the latest. */
	function sendView(now = false) {
		clearTimeout(pendingView);
		const view = here.view;
		if (!view) return;
		const wait = lastView + VIEW_INTERVAL_MS - Date.now();
		if (!now && wait > 0) {
			pendingView = setTimeout(() => sendView(true), wait);
			return;
		}
		lastView = Date.now();
		send({ type: 'view', view });
	}

	$effect(() => {
		if (here.view && connected) sendView();
	});
</script>

<!--
	Who else has this table open, held as one connection to the table's room. A table's bottom edge
	belongs to its bars, so the count waits under the navigation, beside the chat's button.
-->
{#if connected && others > 0}<PresenceButton {others} {people} onfollow={(id) => here.follow?.(id)} corner="top-right" />{/if}
