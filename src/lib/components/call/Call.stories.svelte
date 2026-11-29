<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import CallDock, { type CallTileView } from './CallDock.svelte';

	const { Story } = defineMeta({ title: 'Tables/Call', component: CallDock, tags: ['!autodocs'] });
	const robin: CallTileView = { id: 'robin', name: 'Robin Sloan', audio: true, video: false, state: 'connected' };
	const ada: CallTileView = { id: 'ada', name: 'Ada', audio: false, video: false, state: 'connecting' };
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Call } from '$lib/call.svelte';
	import { callHub, storyMedia } from '$lib/storybook/call';
	import CallTile from './CallTile.svelte';

	// A whole call on one page: Casey and a guest, each with their own controls, joined by real
	// connections through a stand-in for the table's room.
	const hub = callHub();
	const casey = new Call({ room: hub.room('owner'), media: storyMedia('Casey', 215) });
	const guest = new Call({ room: hub.room('guest'), media: storyMedia('Robin', 20) });
	casey.open();
	guest.open();
	onDestroy(() => { casey.close(); guest.close(); });
	let name = $state('Robin');
</script>

<!-- A tile is a camera's picture, or initials when it is off. -->
<Story asChild name="Tiles">
	<div class="tiles">
		<CallTile name="Casey Gollan" />
		<CallTile name="Robin Sloan" audio={false} />
		<!-- Their view of the table can be followed by pressing the tile; the second is being followed. -->
		<CallTile name="Robin Sloan" follow={{ color: '#2ee66b', on: false }} onfollow={() => {}} />
		<CallTile name="Ada" follow={{ color: '#ff8a00', on: true }} onfollow={() => {}} />
		<CallTile name="Ada" state="connecting" />
		<CallTile name="A very long name that has to be cut short" state="failed" />
	</div>
</Story>

<!-- The owner, before a call: one button. -->
<Story asChild name="Owner, no call"><div class="corner"><CallDock status="open" role="owner" people={[]} /></div></Story>

<!-- A guest who opened an invitation: asked what to be called, then on the call. -->
<Story asChild name="Guest, invited"><div class="corner"><CallDock status="open" role="guest" people={[{ ...robin, id: 'casey', name: 'Casey' }]} name="Robin" /></div></Story>

<Story asChild name="On a call">
	<div class="corner">
		<CallDock status="joined" role="owner" people={[robin, ada]} self={{ name: 'You', audio: true, video: false }} oninvite={async () => 'https://caseyagollan.com/tables/example?pass=…'} onend={() => {}} onremove={() => {}} />
	</div>
</Story>

<Story asChild name="Guest, being written down">
	<div class="corner"><CallDock status="joined" role="guest" people={[{ ...robin, id: 'casey', name: 'Casey' }]} self={{ name: 'You', audio: false, video: false }} listening /></div>
</Story>

<Story asChild name="Microphone blocked">
	<div class="corner"><CallDock status="open" role="owner" people={[]} notice="The microphone is blocked for this site. Allow it in the browser’s site settings." /></div>
</Story>

<Story asChild name="Full"><div class="corner"><CallDock status="open" role="owner" people={[robin, ada, { ...robin, id: 'c', name: 'Cy' }, { ...robin, id: 'd', name: 'Dee' }]} full /></div></Story>

<!-- Join on both sides: each hears and sees the other, with the camera and microphone switched from either. -->
<Story asChild name="Two people, live">
	<div class="pair">
		<section aria-label="Casey’s page">
			<CallDock status={casey.status === 'closed' ? 'open' : casey.status} role="owner" people={casey.people} self={{ name: 'You', audio: casey.audio, video: casey.video, stream: casey.stream }} full={casey.full} notice={casey.notice}
				onjoin={() => void casey.join({ name: 'Casey', video: true })} onleave={() => casey.leave()} onaudio={(on) => casey.setAudio(on)} onvideo={(on) => void casey.setVideo(on)} oninvite={async () => `${location.origin}/tables/example?pass=story`} onend={() => casey.end()} onremove={(who) => casey.remove(who)} />
		</section>
		<section aria-label="A guest’s page">
			<CallDock status={guest.status === 'closed' ? 'open' : guest.status} role="guest" people={guest.people} self={{ name: 'You', audio: guest.audio, video: guest.video, stream: guest.stream }} bind:name full={guest.full} notice={guest.notice} listening={guest.listening}
				onjoin={(as) => void guest.join({ name: as })} onleave={() => guest.leave()} onaudio={(on) => guest.setAudio(on)} onvideo={(on) => void guest.setVideo(on)} />
		</section>
	</div>
</Story>

<style>
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, 7rem);
		gap: var(--space-2);
		padding: var(--space-4);
	}

	.corner {
		display: flex;
		justify-content: flex-end;
		min-height: 16rem;
		padding: var(--space-4);
	}

	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-6);
		min-height: 20rem;
		padding: var(--space-4);
	}

	.pair section {
		display: flex;
		justify-content: flex-end;
	}
</style>
