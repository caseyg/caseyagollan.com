<script module lang="ts">
	export interface ArenaState {
		configured: boolean;
		connection?: { connected: boolean; account?: string; accountUrl?: string; connectedAt?: number; broken?: { at: number; reason: string } };
		error?: string;
	}
</script>

<script lang="ts">
	import OAuthConnection, { type OAuthConnectionView } from './account/OAuthConnection.svelte';

	interface Props {
		/** The owner's CSRF token, sent with each change. */
		csrf?: string;
		/** What the sign-in callback reported: `connected`, or `error` with a message. */
		result?: string | null;
		message?: string | null;
		/** Stand-ins for the requests, for stories. */
		load?: () => Promise<ArenaState>;
		connect?: () => Promise<{ redirect?: string; error?: string }>;
		disconnect?: () => Promise<ArenaState>;
	}

	let { csrf, result, message, load, connect, disconnect }: Props = $props();

	const view = ({ configured, connection, error }: ArenaState): OAuthConnectionView => ({ configured, ...(error ? { error } : {}), ...connection });
</script>

<!-- The account the Are.na import reads with. Without one it reads as anyone would, more slowly. -->
<OAuthConnection id="arena" title="Are.na" endpoint="/api/arena/oauth" {view} reads {csrf} {result} {message} {load} {connect} {disconnect} />
