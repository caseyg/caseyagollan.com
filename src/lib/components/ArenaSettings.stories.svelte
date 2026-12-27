<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ArenaSettings, { type ArenaState } from './ArenaSettings.svelte';

	const now = Date.UTC(2026, 11, 27, 15);
	const later = <T,>(value: T) => () => new Promise<T>((resolve) => setTimeout(() => resolve(value), 500));
	const connection = { connected: true, account: 'casey-gollan', accountUrl: 'https://www.are.na/casey-gollan', connectedAt: now };
	const connected: ArenaState = { configured: true, connection };
	const notConnected: ArenaState = { configured: true, connection: { connected: false } };

	const { Story } = defineMeta({ title: 'Site/ArenaSettings', component: ArenaSettings, parameters: { docs: { story: { height: '260px' } } } });
</script>

<!-- On /account under Saves, for the signed-in owner. -->
<Story name="Not connected" args={{ load: later(notConnected), connect: later({ error: 'Stories don’t open Are.na.' }) }} />

<Story name="Connected" args={{ load: later(connected), disconnect: later(notConnected) }} />

<!-- Back from Are.na's sign-in page. -->
<Story name="Just connected" args={{ result: 'connected', load: later(connected) }} />

<Story name="Needs reconnecting" args={{ load: later({ configured: true, connection: { ...connection, connected: false, broken: { at: now, reason: 'Are.na refused the token (HTTP 401)' } } }) }} />

<Story name="Sign-in failed" args={{ result: 'error', message: 'Are.na access was not allowed.', load: later(notConnected) }} />
