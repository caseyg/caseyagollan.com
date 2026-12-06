<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import type { AuthOperations } from '$lib/server/indieauth/contracts';
	import { replaceState } from '$app/navigation';
	import { Button, Heading, Notice, Page, PageHeader, Row, RowList, Section, Tabs, type TabItem } from '$lib/components/ui';
	import { issuerName, createPasskey, passkeyError, passkeysSupported as supportsPasskeys, previewSignInHref, safeReturnTo, signInWithPasskey } from '$lib/passkey-login';
	import { rememberOwner } from '$lib/owner';
	import NewsletterSettings from '$lib/components/NewsletterSettings.svelte';
	import BlueskySettings from '$lib/components/BlueskySettings.svelte';
	import MastodonSettings from '$lib/components/MastodonSettings.svelte';
	import PostFormat from '$lib/components/account/PostFormat.svelte';
	import DeliverySettings from '$lib/components/account/DeliverySettings.svelte';
	import McpConnections from '$lib/components/account/McpConnections.svelte';
	import SourceCache from '$lib/components/account/SourceCache.svelte';
	import PictureText from '$lib/components/account/PictureText.svelte';
	import AccountSignIn from '$lib/components/account/AccountSignIn.svelte';
	import ConsentRequest from '$lib/components/account/ConsentRequest.svelte';
	import Passkeys from '$lib/components/account/Passkeys.svelte';
	import AccessTokens from '$lib/components/account/AccessTokens.svelte';
	import SkillsManager from '$lib/components/skills/SkillsManager.svelte';
	import { accountDate } from '$lib/components/account/scopes';
	import { ACCOUNT_SECTIONS, accountPlace } from '$lib/account-sections';

	/** `signInWith` is set on branch previews, which sign in through that site instead of a passkey. */
	type Session = { authenticated: boolean; csrf?: string; expiresAt?: number; credentialCount: number; setupAvailable: boolean; signInWith?: string };
	type Request = { clientId: string; redirectUri: string; scope: string[] };
	type Token = AuthOperations['listTokens']['output'][number];
	type Credential = { id: string; createdAt: number; deviceType?: string; backedUp?: boolean };

	const SECTIONS: TabItem[] = [...ACCOUNT_SECTIONS];
	let section = $state<string>(SECTIONS[0].value);
	let session = $state<Session | null>(null);
	let request = $state<Request | null>(null);
	let selectedScopes = $state<string[]>([]);
	let tokens = $state<Token[]>([]);
	let credentials = $state<Credential[]>([]);
	let newToken = $state('');
	let busy = $state(false);
	let error = $state('');
	let notice = $state('');
	let ready = $state(false);
	let passkeysSupported = $state(false);
	let loadedRequestId = $state<string | null>(null);
	let requestError = $state('');
	const requestId = $derived(page.url.searchParams.get('request'));
	const previewFailed = $derived(page.url.searchParams.get('signin') === 'failed');
	const previewReturn = $derived(safeReturnTo(page.url.searchParams.get('returnTo'), page.url.origin) ?? '/account');
	function returnToPage() {
		const target = safeReturnTo(page.url.searchParams.get('returnTo'), page.url.origin);
		if (!target || requestId) return false;
		window.location.replace(target);
		return true;
	}

	async function api<T>(path: string, body?: unknown): Promise<T> {
		const response = await fetch(path, {
			method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', cache: 'no-store',
			headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
			body: body === undefined ? undefined : JSON.stringify(body)
		});
		if (!response.ok) {
			if (path.startsWith('/auth/request?') && [400, 404, 410].includes(response.status)) throw new Error('This app connection request has expired or is invalid. Return to the app and start again.');
			if (response.status === 401) throw new Error('Your sign-in has expired. Sign in again to continue.');
			if (response.status === 429) throw new Error('Too many attempts. Please wait before trying again.');
			if (response.status === 503) throw new Error('Account access is temporarily unavailable. Please try again later.');
			throw new Error('This request could not be completed. Refresh the page and try again.');
		}
		return response.json();
	}
	async function refresh() {
		session = await api<Session>('/auth/session');
		// Edit links on static pages follow the real session, so an expired one hides them too.
		rememberOwner(session.authenticated);
		if (session.authenticated) {
			if (returnToPage()) return;
			[tokens, credentials] = await Promise.all([api<Token[]>('/auth/tokens'), api<Credential[]>('/auth/credentials')]);
			if (requestId) {
				requestError = '';
				try {
					const pending = await api<Request | null>(`/auth/request?id=${encodeURIComponent(requestId)}`);
					if (!pending) throw new Error('This app connection request has expired or is invalid. Return to the app and start again.');
					request = pending;
					if (loadedRequestId !== requestId) {
						selectedScopes = [...pending.scope];
						loadedRequestId = requestId;
					}
				} catch (cause) {
					request = null;
					requestError = cause instanceof Error ? cause.message : 'The app connection request could not be loaded. Return to the app and start again.';
				}
			}
		} else { tokens = []; credentials = []; newToken = ''; request = null; }
	}
	async function run(action: () => Promise<void>) {
		if (busy) return;
		busy = true; error = ''; notice = '';
		try { await action(); }
		catch (cause) {
			error = passkeyError(cause);
		} finally { busy = false; }
	}
	onMount(() => {
		passkeysSupported = supportsPasskeys();
		void run(async () => {
			try { await refresh(); } finally { ready = true; }
			await land();
		});
	});
	async function login() {
		await run(async () => {
			await signInWithPasskey();
			if (returnToPage()) return;
			await refresh(); notice = 'You are signed in.';
		});
	}
	async function register(setupToken = '') {
		await run(async () => {
			const authorization = session?.authenticated ? { csrf: session.csrf } : { setupToken };
			{
				const challenge = await api<{ id: string; options: PublicKeyCredentialCreationOptionsJSON }>('/auth/passkey/register/options', authorization);
				const response = await createPasskey(challenge.options);
				await api('/auth/passkey/register/verify', { id: challenge.id, response, ...authorization });
				await refresh(); notice = 'Passkey added.';
			}
		});
	}
	async function consent() {
		await run(async () => {
			const result = await api<{ redirect: string }>('/auth/consent', { id: requestId, scope: selectedScopes, csrf: session?.csrf });
			window.location.assign(result.redirect);
		});
	}
	async function createToken(name: string, scope: string[]) {
		await run(async () => {
			newToken = '';
			const result = await api<{ access_token: string }>('/auth/tokens', { scope, name, csrf: session?.csrf });
			newToken = result.access_token;
			await refresh();
		});
	}
	const revokeToken = (id: string) => run(async () => { await api('/auth/tokens/revoke', { id, csrf: session?.csrf }); newToken = ''; await refresh(); notice = 'Access revoked.'; });
	const removePasskey = (id: string) => run(async () => { await api('/auth/credentials/remove', { id, csrf: session?.csrf }); await refresh(); notice = 'Passkey removed.'; });
	const copyToken = () => run(async () => { await navigator.clipboard.writeText(newToken); notice = 'Token copied.'; });
	const signOut = () => run(async () => { await api('/auth/logout', { csrf: session?.csrf }); rememberOwner(false); newToken = ''; await refresh(); notice = 'You are signed out.'; });

	// The open group is part of the address, so it can be linked to and survives a reload.
	function openSection(value: string) {
		section = value;
		const url = new URL(page.url);
		url.hash = value;
		replaceState(url, page.state);
	}
	/** Opens the group the address names and, when it names a block inside one, brings that into view. */
	async function land() {
		const place = accountPlace(new URL(window.location.href));
		section = place.section ?? section;
		if (!place.anchor) return;
		await tick();
		const block = document.getElementById(place.anchor);
		if (!block) return;
		// The blocks above fill in as their requests answer, so keep it in view until they settle or the reader moves.
		const show = () => block.scrollIntoView({ block: 'start' });
		const settling = new ResizeObserver(show);
		const stop = () => { settling.disconnect(); for (const kind of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.removeEventListener(kind, stop); };
		settling.observe(document.body);
		for (const kind of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(kind, stop, { passive: true });
		setTimeout(stop, 3000);
		show();
	}
	const onhashchange = () => void land();
	const signedOut = $derived(!!session && !session.authenticated);
	/** An app's request, or a sign-in, is one decision: it gets the page to itself. */
	const focused = $derived(!!requestId || signedOut);
</script>

<svelte:head><title>Account · Casey Gollan</title><meta name="robots" content="noindex, nofollow" /></svelte:head>
<svelte:window {onhashchange} />

<Page as="main" width={focused ? 'reading' : 'wide'} aria-busy={busy}>
	<PageHeader trail={[{ label: 'Casey Gollan', href: '/', icon: '👋' }]} title={focused ? 'Account' : undefined} tight>
		{#if !focused}
			<div class="title">
				<Heading level={1} size="display">Account</Heading>
				{#if session?.authenticated}
					<span class="shortcuts">
						<Button size="sm" href="/new/">New post</Button>
						<Button size="sm" href="/readwise">Review bookmarks</Button>
						<Button size="sm" href="/home/edit">Homepage text</Button>
						<Button size="sm" href="/posts/stats/people/edit">People</Button>
						<Button size="sm" href="/?graph=edit">Homepage graph</Button>
					</span>
				{/if}
			</div>
		{/if}
	</PageHeader>
	{#if error}<Notice tone="error">{error}</Notice>{/if}
	<p class="status" role="status" aria-live="polite">{busy && ready ? 'Please wait…' : notice}</p>
	{#if !ready && !error}<p class="status">Loading account…</p>{/if}
	{#if previewFailed && signedOut}<Notice tone="error">Sign-in could not be completed. Please try again.</Notice>{/if}
	{#if session && signedOut}
		<AccountSignIn
			signInWith={session.signInWith}
			returnTo={previewReturn}
			hasPasskey={session.credentialCount > 0}
			setupAvailable={session.setupAvailable}
			{passkeysSupported}
			{busy}
			reason={requestId ? 'An app is asking for access. Sign in to review its request.' : undefined}
			onlogin={login}
			onsetup={register}
		/>
	{:else if requestId && ready}
		{#if request}
			<ConsentRequest clientId={request.clientId} redirectUri={request.redirectUri} scope={request.scope} bind:selected={selectedScopes} {busy} onallow={consent} />
		{:else if requestError}
			<Notice tone="error">{requestError}</Notice>
			<Button href="/account">Go to your account</Button>
		{/if}
	{:else if session?.authenticated}
		{@const owner = session}
		<Tabs tabs={SECTIONS} label="Account settings" bind:value={() => section, openSection}>
			{#snippet panel(value)}
				{#if value === 'posting'}
					<div id="format"><PostFormat csrf={owner.csrf} /></div>
					<BlueskySettings csrf={owner.csrf} result={page.url.searchParams.get('bluesky')} message={page.url.searchParams.get('message')} />
					<MastodonSettings csrf={owner.csrf} result={page.url.searchParams.get('mastodon')} message={page.url.searchParams.get('message')} />
					<div id="sending"><DeliverySettings csrf={owner.csrf} /></div>
					<div id="newsletter"><NewsletterSettings csrf={owner.csrf} /></div>
				{:else if value === 'saves'}
					<div id="sources"><SourceCache csrf={owner.csrf} /></div>
					<div id="pictures"><PictureText csrf={owner.csrf} /></div>
				{:else if value === 'chat'}
					<McpConnections csrf={owner.csrf} result={page.url.searchParams.get('mcp')} server={page.url.searchParams.get('server')} message={page.url.searchParams.get('message')} />
					<div id="skills"><SkillsManager /></div>
				{:else if value === 'security'}
					{#if owner.signInWith}
						<Section title="Passkeys and tokens">
							<p>Signed in to this preview through {issuerName(owner.signInWith)}. Passkeys and access tokens are managed there.</p>
							<Button href={new URL('/account#security', owner.signInWith).href}>Open {issuerName(owner.signInWith)}</Button>
						</Section>
					{:else}
						<div id="passkeys"><Passkeys {credentials} {busy} {passkeysSupported} onadd={() => register()} onremove={removePasskey} /></div>
						<div id="tokens"><AccessTokens {tokens} {newToken} {busy} oncreate={createToken} onrevoke={revokeToken} oncopy={copyToken} ondismiss={() => { newToken = ''; }} /></div>
					{/if}
					<div id="session"><Section title="This session">
						<RowList label="This session">
							<Row title="Signed in on this browser" detail={owner.expiresAt ? `Until ${accountDate(owner.expiresAt)}` : undefined}>
								{#snippet action()}<Button size="sm" disabled={busy} onclick={signOut}>Sign out</Button>{/snippet}
							</Row>
						</RowList>
					</Section></div>
				{/if}
			{/snippet}
		</Tabs>
	{/if}
</Page>

<style>
	/* The owner's two pages with no place in the navigation sit beside the title. */
	.title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
	.shortcuts { display: flex; flex-wrap: wrap; gap: var(--space-2); }
	.status { min-height: 1.5em; margin: var(--space-2) 0; color: var(--text-secondary); font-size: var(--fs-sm); }
	.status:empty { display: none; }
</style>
