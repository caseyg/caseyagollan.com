<script lang="ts">
	import { onMount } from 'svelte';
	import ComposerBar from '$lib/components/composer/ComposerBar.svelte';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import TelescopeEditor from '$lib/components/home/TelescopeEditor.svelte';
	import { Button, Notice, Page, PageHeader } from '$lib/components/ui';
	import { DEFAULT_HOME_TEXT, HOME_TEXT_API, demoRequested, readDemoText, writeDemoText } from '$lib/home-text';
	import { cleanTelescope } from '$lib/telescope';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** `?owner=demo` off production: the editor without signing in, the text kept in this browser. */
	let demo = $state(false);
	let text = $state(data.signedIn ? data.text : '');
	let saved = $state(data.signedIn ? data.text : '');
	let saving = $state(false);
	let failure = $state('');
	let editor = $state<ReturnType<typeof TelescopeEditor>>();

	const open = $derived(data.signedIn || demo);
	const changed = $derived(text !== saved);
	const home = $derived(demo ? '/?owner=demo' : '/');

	onMount(() => {
		if (data.signedIn || !demoRequested()) return;
		demo = true;
		text = saved = readDemoText() ?? DEFAULT_HOME_TEXT;
	});

	async function save() {
		if (saving) return;
		failure = '';
		const clean = cleanTelescope(text);
		if (!clean) { failure = 'The text needs at least one line, and can’t be longer than 64 KB.'; return; }
		if (demo) { writeDemoText(clean); saved = text; return; }
		if (!data.signedIn) return;
		saving = true;
		try {
			const response = await fetch(HOME_TEXT_API, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-csrf-token': data.csrf }, body: JSON.stringify({ text: clean }) });
			const answer = (await response.json().catch(() => ({}))) as { error?: string };
			if (!response.ok) throw new Error(answer.error ?? 'The text wasn’t saved. Try again in a moment.');
			saved = text;
		} catch (cause) {
			failure = cause instanceof Error ? cause.message : 'The text wasn’t saved. Try again in a moment.';
		} finally { saving = false; }
	}

	/** Keeps a picture with the site's media and answers its address; the demo keeps it in the page. */
	async function upload(file: File): Promise<string> {
		if (demo || !data.signedIn) return URL.createObjectURL(file);
		const body = new FormData();
		body.append('file', file);
		const response = await fetch('/new/media/', { method: 'POST', body, credentials: 'same-origin', headers: { 'x-csrf-token': data.csrf } });
		const location = response.headers.get('Location');
		if (!response.ok || !location) {
			const answer = (await response.json().catch(() => ({}))) as { error_description?: string };
			throw new Error(answer.error_description ?? 'The upload failed.');
		}
		return location;
	}

	const canUpload = $derived(demo || (data.signedIn && data.uploads));

	function onkeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save(); }
	}

	/*
	 * Unsaved writing is kept in this browser against the saved text it began from, and comes back
	 * when the page is opened again, so leaving never loses it and nothing has to ask.
	 */
	const DRAFT = 'home-text-draft';
	let restored = false;
	onMount(() => {
		try {
			const kept = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as { base?: string; text?: string } | null;
			if (open && kept?.base === saved && typeof kept.text === 'string') text = kept.text;
		} catch { /* Nothing kept. */ }
		restored = true;
	});
	$effect(() => {
		const draft = changed ? JSON.stringify({ base: saved, text }) : null;
		if (!restored) return;
		try { if (draft) localStorage.setItem(DRAFT, draft); else localStorage.removeItem(DRAFT); } catch { /* Kept on the page only. */ }
	});
</script>

<svelte:head><title>Edit homepage text · Casey Gollan</title></svelte:head>
<svelte:window {onkeydown} />

<Page as="main" width="full" class="home-edit">
	{#if !open}
		<PageHeader trail={[{ label: 'Casey Gollan', href: '/', icon: '👋' }]} />
		<OwnerSignIn title="Sign in to edit the homepage" />
	{:else}
		<ComposerBar close={{ href: home, label: 'Close' }} title="Homepage text" icon="text">
			{#snippet tools()}
				<Button variant="icon" icon="link" label="Link" onclick={() => editor?.addLink()} />
				{#if canUpload}<Button variant="icon" icon="image" label="Add picture" onclick={() => editor?.choosePicture()} />{/if}
			{/snippet}
			{#snippet actions()}
				<Button variant="primary" disabled={saving || !changed} onclick={save}>{saving ? 'Saving…' : changed ? 'Save' : 'Saved'}</Button>
			{/snippet}
		</ComposerBar>
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<TelescopeEditor bind:this={editor} bind:value={text} upload={canUpload ? upload : undefined} />
	{/if}
</Page>

<style>
	/* Wide enough for the outline and the preview side by side, and no wider. */
	:global(.page.home-edit) {
		max-width: 84rem;
		padding-top: var(--space-6);
	}
</style>
