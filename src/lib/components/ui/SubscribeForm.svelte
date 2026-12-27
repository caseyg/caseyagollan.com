<script module lang="ts">
	/** What `/api/subscribe` answers, and what a `submit` stand-in returns. */
	export type SubscribeOutcome =
		| { ok: true; status: 'subscribed' | 'already' }
		| { ok: true; status: 'followed' | 'following'; handle?: string }
		/** A handle was found: its account's own sign-in page is next. */
		| { ok: true; status: 'redirect'; location: string }
		| { ok: false; status: 'invalid' | 'unavailable' | 'failed' | 'follow-failed'; message: string };

	async function post(action: string, address: string): Promise<SubscribeOutcome> {
		try {
			const response = await fetch(action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ address, back: location.pathname + location.search }) });
			return (await response.json()) as SubscribeOutcome;
		} catch {
			return { ok: false, status: 'failed', message: 'That didn’t go through. Try again in a moment.' };
		}
	}

	/** Remembers an email signup while the reader is away following, so it isn't offered again. */
	const EMAIL_DONE = 'subscribe:email';

	/** Words a reader may not know, linked to who explains them wherever the field's name uses them. */
	const EXPLAINED: Record<string, string> = {
		'Standard.site': 'https://standard.site/',
		'Atmosphere account': 'https://atmosphereaccount.com/'
	};
	const TERMS = /(Standard\.site|Atmosphere account)/;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/svelte/field';
	import Button from './Button.svelte';
	import HandleInput from './HandleInput.svelte';
	import Icon from './Icon.svelte';
	import type { Actor } from '$lib/actor-search';
	import type { SubscribeAnswer } from './subscribeStatus';

	interface Props {
		/** Where the address goes: the page's own Worker endpoint, which tells an email from a handle. */
		action?: string;
		/** Names the field until one way is done; then it names the other. */
		label?: string;
		/** A quiet line under the field, such as how often letters go out. */
		hint?: string;
		buttonLabel?: string;
		/** Hides the label visually, for a form whose context already says what it is. */
		hideLabel?: boolean;
		/** Stand-in for the request, for stories and tests. */
		submit?: (address: string) => Promise<SubscribeOutcome>;
		/** Stand-in for the account search, for stories and tests. */
		search?: (query: string, options: { signal: AbortSignal }) => Promise<Actor[]>;
		/** The answer to a follow, or a form sent without JavaScript, read back from `?subscribe=` by the page. */
		initial?: SubscribeAnswer;
	}

	let { action = '/api/subscribe', label = 'Get new posts by email, or on Standard.site with an Atmosphere account', hint, buttonLabel = 'Subscribe', hideLabel = false, submit, search, initial }: Props = $props();

	const FALLBACK: Record<string, string> = {
		invalid: 'That doesn’t look like an email address or a handle.',
		unavailable: 'Signup isn’t set up here yet.',
		failed: 'That didn’t go through. Try again in a moment.',
		'follow-failed': 'Following didn’t go through. Try again in a moment.'
	};

	let address = $state('');
	let sending = $state(false);
	let error = $state('');
	let emailed = $state<{ status: 'subscribed' | 'already' | 'confirmed'; email?: string } | null>(null);
	let followed = $state<{ status: 'followed' | 'following'; handle?: string } | null>(null);

	function settle({ status, handle }: SubscribeAnswer, email?: string) {
		if (status === 'subscribed' || status === 'already' || status === 'confirmed') emailed = { status, email };
		else if (status === 'followed' || status === 'following') followed = { status, handle };
		else error = FALLBACK[status];
	}
	// svelte-ignore state_referenced_locally
	if (initial) settle(initial);

	onMount(() => {
		if (!initial || emailed) return;
		try {
			const kept = sessionStorage.getItem(EMAIL_DONE);
			sessionStorage.removeItem(EMAIL_DONE);
			if (kept) emailed = JSON.parse(kept);
		} catch { /* storage is off: email is only offered again */ }
	});

	const prompt = $derived(emailed ? 'Also follow on Standard.site with an Atmosphere account' : followed ? 'Also get new posts by email' : label);
	const placeholder = $derived(emailed ? '@you.bsky.social' : followed ? 'you@example.com' : 'Email or @handle');

	async function onsubmit(event: SubmitEvent) {
		event.preventDefault();
		if (sending) return;
		sending = true;
		error = '';
		const value = address.trim();
		const outcome = await (submit ? submit(value) : post(action, value));
		if (outcome.ok && outcome.status === 'redirect') {
			try {
				if (emailed) sessionStorage.setItem(EMAIL_DONE, JSON.stringify(emailed));
			} catch { /* as above */ }
			// Still sending: the page is leaving.
			location.assign(outcome.location);
			return;
		}
		sending = false;
		if (outcome.ok) {
			settle(outcome, value);
			address = '';
		} else error = outcome.message || FALLBACK[outcome.status];
	}
</script>

<!-- Back from the sign-in page with the browser's own button, the page is as it was left: mid-send. -->
<svelte:window onpageshow={(event) => { if (event.persisted) sending = false; }} />

<!--
	One field for both ways to subscribe. An address with an @ inside goes to the newsletter;
	anything else is a handle, followed on Standard.site. Once one is done the field offers the
	other. Its label sits below it, after any error, so the field comes first.
-->
<div class="subscribe">
	<div class="done" role="status">
		{#if emailed}
			<div>
				<Icon name="status" size={18} />
				<p>
					{#if emailed.status === 'confirmed'}<strong>You’re subscribed</strong> by email.{:else if emailed.status === 'already'}<strong>You’re already on the list.</strong>{:else}<strong>Check your inbox</strong> to confirm {emailed.email || 'your address'}.{/if}
					<button type="button" class="again" onclick={() => (emailed = null)}>Use another address</button>
				</p>
			</div>
		{/if}
		{#if followed}
			<div>
				<Icon name="status" size={18} />
				<p><strong>{followed.status === 'following' ? 'You already follow' : 'You’re following'}</strong> on Standard.site{followed.handle ? ` as @${followed.handle}` : ''}.</p>
			</div>
		{/if}
	</div>
	{#if !(emailed && followed)}
		<form class="subscribe-form" method="post" {action} {onsubmit}>
			<Field name="address" invalid={error ? true : undefined}>
				<div class="row">
					<HandleInput bind:value={address} class="subscribe-form-input" name="address" required readonly={sending} suggest={!followed} autocomplete={emailed ? 'username' : 'email'} {placeholder} {search} onchange={() => (error = '')} />
					<Button type="submit" variant="primary" disabled={sending}>{sending ? 'Sending…' : buttonLabel}</Button>
				</div>
				<FieldError class="subscribe-form-error" match={error ? true : undefined}>
					{#snippet children(state)}{error || state.message}{/snippet}
				</FieldError>
				<FieldLabel class={hideLabel && !emailed && !followed ? 'visually-hidden' : 'subscribe-form-label'}>
					{#if hideLabel && !emailed && !followed}{prompt}{:else}{#each prompt.split(TERMS) as part, index (index)}{#if EXPLAINED[part]}<a href={EXPLAINED[part]} target="_blank" rel="noopener">{part}</a>{:else}{part}{/if}{/each}{/if}
				</FieldLabel>
				{#if hint && !error}<FieldDescription class="subscribe-form-hint">{hint}</FieldDescription>{/if}
			</Field>
			<!-- Left empty by people, filled by bots; the server pretends a filled one worked. -->
			<input class="trap" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" />
		</form>
	{/if}
</div>

<style>
	.subscribe-form {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
	}

	:global(.subscribe-form-label) {
		display: block;
		margin-top: var(--space-3);
		text-wrap: pretty;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	:global(.subscribe-form-label) a {
		color: inherit;
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	@media (hover: hover) {
		:global(.subscribe-form-label) a:hover {
			color: var(--text-primary);
		}
	}

	.row {
		display: flex;
		gap: var(--space-2);
	}

	:global(.subscribe-form-input) {
		flex: 1;
		min-width: 0;
	}

	:global(.subscribe-form-input::placeholder) {
		color: var(--text-muted);
	}

	:global(.subscribe-form-error),
	:global(.subscribe-form-hint) {
		margin: var(--space-1) 0 0;
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
	}

	:global(.subscribe-form-error) {
		color: var(--text-primary);
	}

	:global(.subscribe-form-hint) {
		color: var(--text-muted);
	}

	.trap {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		opacity: 0;
		pointer-events: none;
	}

	.subscribe {
		display: flex;
		flex-direction: column;
		gap: var(--space-3);
		min-width: 0;
	}

	.done {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.done:not(:has(*)) {
		display: none;
	}

	.done > div {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.done p {
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.again {
		display: block;
		margin-top: var(--space-1);
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-secondary);
		font: inherit;
		font-size: var(--fs-xs);
		text-decoration: underline;
		text-underline-offset: 2px;
		cursor: pointer;
	}

	@media (hover: hover) {
		.again:hover {
			color: var(--text-primary);
		}
	}
</style>
