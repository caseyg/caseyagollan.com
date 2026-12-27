<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SubscribeForm from './SubscribeForm.svelte';
	import { actorsStandIn, answerAfter, subscribeStandIn } from './subscribeStandIn';
	const { Story } = defineMeta({
		title: 'Primitives/SubscribeForm',
		component: SubscribeForm,
		parameters: { docs: { story: { height: '200px' } } },
		args: { submit: subscribeStandIn, search: actorsStandIn }
	});
</script>

<!-- One field and one button. It posts to `/api/subscribe`, where an email address joins the newsletter on Buttondown and a handle leaves for its account's sign-in page to follow on Standard.site. Then the field offers the other. Here the request is stood in for. -->
<Story name="Default" />

<Story name="With hint" args={{ hint: 'New posts, now and then. Unsubscribe anytime.' }} />

<!-- For a place that already says what it is, such as the Subscribe menu. -->
<Story name="Hidden label" args={{ hideLabel: true }} />

<Story name="Subscribed" args={{ initial: { status: 'subscribed' } }} />

<!-- Back from Buttondown's confirmation link, as `/posts?subscribe=confirmed`. -->
<Story name="Confirmed" args={{ initial: { status: 'confirmed' } }} />

<!-- Back from the account's sign-in page, as `?subscribe=followed&as=name.bsky.social`. -->
<Story name="Followed" args={{ initial: { status: 'followed', handle: 'name.bsky.social' } }} />

<Story name="Already following" args={{ initial: { status: 'following', handle: 'a-rather-long-name.someone-elses-domain.example.com' } }} />

<Story name="Follow failed" args={{ initial: { status: 'follow-failed' } }} />

<Story name="Handle not found" args={{ submit: answerAfter({ ok: false, status: 'follow-failed', message: 'Couldn’t find @name.example.com.' }) }} />

<Story name="Already subscribed" args={{ submit: answerAfter({ ok: true, status: 'already' }) }} />

<Story name="Server error" args={{ submit: answerAfter({ ok: false, status: 'failed', message: 'That didn’t go through. Try again in a moment.' }) }} />

<!-- A branch preview has no Buttondown key, so the endpoint says so. -->
<Story name="Not set up" args={{ initial: { status: 'unavailable' } }} />

<Story asChild name="Narrow">
	<div style="width: 18rem"><SubscribeForm submit={subscribeStandIn} /></div>
</Story>
