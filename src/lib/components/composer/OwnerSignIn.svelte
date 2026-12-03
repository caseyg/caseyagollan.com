<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { issuerName, passkeyError, passkeysSupported as supportsPasskeys, previewSignInHref, previewSignInIssuer, signInWithPasskey } from '$lib/passkey-login';
	import { Button, Gate, Notice } from '$lib/components/ui';

	/**
	 * `title` says what signing in is for. `signInWith` is the site a branch preview signs in
	 * through; it is looked up when not given.
	 */
	let { title = 'Sign in to post', signInWith }: { title?: string; signInWith?: string } = $props();
	let signingIn = $state(false);
	let signInError = $state('');
	let passkeysSupported = $state(false);
	let ready = $state(false);
	let issuer = $state<string | undefined>();
	const via = $derived(signInWith ?? issuer);
	// Signing in here sets the owner hint; pages clear it themselves once they see the session has ended.
	onMount(() => {
		passkeysSupported = supportsPasskeys();
		if (signInWith) { ready = true; return; }
		void previewSignInIssuer().then((value) => { issuer = value; ready = true; });
	});
	async function login() {
		if (signingIn) return;
		signingIn = true; signInError = '';
		try {
			await signInWithPasskey();
			window.location.replace(page.url.pathname + page.url.search + page.url.hash);
		} catch (cause) { signInError = passkeyError(cause); }
		finally { signingIn = false; }
	}
</script>

<Gate {title}>
	{#if via}
		<Button variant="primary" href={previewSignInHref(page.url.pathname + page.url.search + page.url.hash)} data-sveltekit-reload>Sign in with {issuerName(via)}</Button>
	{:else}
		{#if signInError}<Notice tone="error">{signInError}</Notice>{/if}
		{#if ready && !passkeysSupported}<Notice tone="error">This browser does not support passkeys. Open this page in a browser with passkey support to sign in.</Notice>{/if}
		<Button variant="primary" disabled={signingIn || !ready || !passkeysSupported} onclick={login}>{signingIn ? 'Signing in…' : 'Sign in with passkey'}</Button>
		<noscript><p>Enable JavaScript to sign in with your passkey.</p></noscript>
	{/if}
</Gate>
