<script lang="ts">
	import { onMount, tick } from 'svelte';
	import WebmentionList from './WebmentionList.svelte';
	import { applyModeration, emptyModeration, type ModerationAction } from '$lib/webmentions';
	import { loadMentions, remark, type MentionsSession, type ShownMention } from '$lib/webmentions-client';

	interface Props {
		/** The post's path. */
		url: string;
		/** Addresses the post had before a rename; their mentions show here too. */
		previous?: string[];
		/** The post's own social copies, so a thread it went out as shows as one. */
		syndication?: string[];
	}

	let { url, previous = [], syndication = [] }: Props = $props();

	let session = $state<MentionsSession | null>(null);
	let mentions = $state<ShownMention[]>([]);
	let moderation = $state(emptyModeration());
	let loading = $state(true);

	onMount(() => {
		loadMentions([url, ...previous])
			.then((loaded) => {
				session = loaded;
				mentions = loaded.mentions;
				moderation = loaded.moderation;
			})
			.catch((cause) => console.error('Webmentions error:', cause))
			.finally(async () => {
				loading = false;
				await tick();
				revealIfLinked();
			});
	});

	/**
	 * The section only exists once mentions arrive, after the browser has already
	 * tried (and failed) to jump to #webmentions, so the jump is made here instead.
	 */
	function revealIfLinked() {
		if (location.hash !== '#webmentions') return;
		document.getElementById('webmentions')?.scrollIntoView({ block: 'start' });
	}

	/** Shows the change at once and puts it back if it wasn't saved. */
	async function moderate(change: ModerationAction) {
		if (!session) return;
		const before = moderation;
		moderation = applyModeration(moderation, change);
		mentions = remark(mentions, moderation);
		try {
			await session.moderate(change);
		} catch (cause) {
			moderation = before;
			mentions = remark(mentions, before);
			throw cause;
		}
	}
</script>

<WebmentionList {mentions} {moderation} {loading} {syndication} mode={session?.mode ?? 'visitor'} onModerate={moderate} />
