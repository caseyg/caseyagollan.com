<script lang="ts">
	import FactCard from './FactCard.svelte';
	import CollectionItems from './CollectionItems.svelte';
	import DateBadge from './DateBadge.svelte';
	import TimeRange from './TimeRange.svelte';
	import PlaceName from './PlaceName.svelte';
	import PlaceLines from './PlaceLines.svelte';
	import Stars from '$lib/components/ui/Stars.svelte';
	import type { IconName } from '$lib/components/ui/Icon.svelte';
	import { postFacts, type PostFact, type Work } from '$lib/post-facts';
	import { getPostPermalink, type Post } from '$lib/posts-types';

	/**
	 * A post's structured details (`postFacts`), each drawn as a `FactCard`: an event's calendar page, time and
	 * place; an RSVP's answer and event; a checkin's venue; a book, film or album; a review's stars; a recipe's
	 * ingredients; an itinerary's legs; a workout. The same on a post's page and on its card in a feed.
	 * Microformats sit on the elements: nested objects (`p-checkin h-card`, `p-read-of h-cite`) on their card,
	 * a root's own properties (an event's `dt-start`, a venue's address) loose inside the post.
	 */
	interface Props {
		post: Post;
		/** Facts worked out already, to draw instead of the post's. */
		facts?: PostFact[];
		/** On a card in a feed: a long collection shows its first few items and links to the rest. */
		brief?: boolean;
	}

	let { post, facts, brief = false }: Props = $props();
	const shown = $derived(facts ?? postFacts(post));

	const CITE_ICONS: Record<string, IconName> = { 'read-of': 'book', 'watch-of': 'tv', 'listen-of': 'headphones', 'play-of': 'gamepad', 'jam-of': 'music' };
	const RSVP_ICONS: Record<string, IconName> = { yes: 'check', no: 'close', maybe: 'calendar', interested: 'star' };
	const TRANSIT_ICONS: Record<string, IconName> = { air: 'plane', plane: 'plane', flight: 'plane' };
</script>

{#snippet work(item: Work)}
	{#if item.url}<a class="u-url p-name" href={item.url}>{item.name}</a>{:else}<span class="p-name">{item.name}</span>{/if}
{/snippet}
{#snippet authors(item: Work)}
	{#if item.authors.length}<p class="fact-line">by {#each item.authors as author, i (i)}{i > 0 ? ', ' : ''}<span class="p-author">{author}</span>{/each}</p>{/if}
{/snippet}

<div class="post-facts">
	{#each shown as fact, index (index)}
		{#if fact.kind === 'event'}
			<!-- The post is the h-event, so its times and place are its own properties. -->
			{#snippet badge()}<DateBadge when={fact.start!} />{/snippet}
			<FactCard icon="calendar" badge={fact.start ? badge : undefined}>
				{#snippet title()}{#if fact.start}<TimeRange start={fact.start} end={fact.end} />{:else}Date to come{/if}{/snippet}
				{#if fact.place}
					<div class="p-location h-card">
						<p><PlaceName place={fact.place} /></p>
						<PlaceLines place={fact.place} />
					</div>
				{/if}
				{#each fact.links as link (link.url)}<p class="fact-line"><a class={link.property} href={link.url}>{link.label}</a></p>{/each}
			</FactCard>
		{:else if fact.kind === 'rsvp'}
			<FactCard icon={RSVP_ICONS[fact.answer] ?? 'rsvp'} class="rsvp rsvp--{fact.answer}">
				{#snippet kicker()}<data class="p-rsvp" value={fact.answer}>{fact.label}</data>{/snippet}
				{#snippet title()}{#if fact.event}<a href={fact.event.url}>{fact.event.name}</a>{:else}{fact.label}{/if}{/snippet}
				{#if fact.event && fact.event.name !== fact.event.site}<p class="fact-line">{fact.event.site}</p>{/if}
			</FactCard>
		{:else if fact.kind === 'place'}
			{#if fact.property === 'root'}
				<!-- A venue is the h-card: its name is the post's title. -->
				<FactCard icon="landmark">
					{#if fact.place.url}<p><a class="u-url" href={fact.place.url}>{fact.place.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></p>{/if}
					<PlaceLines place={fact.place} />
				</FactCard>
			{:else}
				<FactCard icon="pin" class="p-{fact.property} {fact.place.name || fact.place.url || fact.place.address.length ? 'h-card' : 'h-geo'}">
					{#snippet kicker()}{fact.verb ?? 'Posted from'}{/snippet}
					{#snippet title()}<PlaceName place={fact.place} />{/snippet}
					<PlaceLines place={fact.place} />
				</FactCard>
			{/if}
		{:else if fact.kind === 'cite'}
			<FactCard icon={CITE_ICONS[fact.property]} class="p-{fact.property} h-cite">
				{#snippet kicker()}{fact.verb}{/snippet}
				{#snippet title()}<cite>{@render work(fact.work)}</cite>{/snippet}
				{@render authors(fact.work)}
			</FactCard>
		{:else if fact.kind === 'review'}
			<FactCard icon="star">
				{#snippet kicker()}Review{/snippet}
				{#snippet title()}{#if fact.item}<span class="p-item h-product">{@render work(fact.item)}</span>{:else}Review{/if}{/snippet}
				{#if fact.rating}<p><Stars rating={fact.rating} best={fact.best} worst={fact.worst} /></p>{/if}
			</FactCard>
		{:else if fact.kind === 'recipe'}
			<FactCard icon="recipe">
				{#snippet kicker()}{[fact.yield && `Makes ${fact.yield}`, fact.duration && `Takes ${fact.duration.label}`].filter(Boolean).join(' · ') || 'Recipe'}{/snippet}
				{#snippet title()}Ingredients{/snippet}
				{#if fact.yield}<data class="p-yield" value={fact.yield}></data>{/if}
				{#if fact.duration}<data class="dt-duration" value={fact.duration.value}></data>{/if}
				<ul class="ingredients">
					{#each fact.ingredients as ingredient, i (i)}<li class="p-ingredient">{ingredient}</li>{/each}
				</ul>
			</FactCard>
		{:else if fact.kind === 'itinerary'}
			{#each fact.legs as leg, i (i)}
				{#snippet badge()}<DateBadge when={leg.departure!} />{/snippet}
				<FactCard icon={TRANSIT_ICONS[leg.transit?.toLowerCase() ?? ''] ?? 'arrow'} badge={leg.departure ? badge : undefined} class="p-itinerary h-leg">
					{#snippet kicker()}{#if leg.transit}<span class="p-transit-type">{leg.transit}</span>{/if}{#if leg.operator}{leg.transit ? ' · ' : ''}<span class="p-operator">{leg.operator}</span>{/if}{#if leg.number}{' '}<span class="p-number">{leg.number}</span>{/if}{#if !leg.transit && !leg.operator && !leg.number}Leg {i + 1}{/if}{/snippet}
					{#snippet title()}<span class="p-origin">{leg.origin}</span> → <span class="p-destination">{leg.destination}</span>{/snippet}
					{#if leg.departure}<p class="fact-line"><TimeRange start={leg.departure} end={leg.arrival} names={['departure', 'arrival']} /></p>{/if}
				</FactCard>
			{/each}
		{:else if fact.kind === 'exercise'}
			<FactCard icon="activity" class="p-exercise h-exercise">
				{#snippet title()}<span class="p-activity">{fact.activity ?? 'Workout'}</span>{/snippet}
				{#if fact.distance || fact.duration}
					<p class="fact-line">{#if fact.distance}<span class="p-distance">{fact.distance}</span>{/if}{fact.distance && fact.duration ? ' · ' : ''}{#if fact.duration}<data class="p-duration" value={fact.duration.value}>{fact.duration.label}</data>{/if}</p>
				{/if}
			</FactCard>
		{:else if fact.kind === 'food'}
			<FactCard icon={fact.property === 'ate' ? 'food' : 'drink'} class="p-{fact.property} h-food">
				{#snippet kicker()}{fact.verb}{/snippet}
				{#snippet title()}<span class="p-name">{fact.name}</span>{/snippet}
			</FactCard>
		{:else if fact.kind === 'collection'}
			{#snippet held()}<CollectionItems items={fact.items} limit={brief ? 11 : undefined} href={brief ? getPostPermalink(post) : undefined} />{/snippet}
			<!-- Pictures get the post's whole width. -->
			{#if fact.items.some((item) => item.photo)}{@render held()}{:else}<FactCard icon="layers">{@render held()}</FactCard>{/if}
		{:else if fact.kind === 'collected'}
			<FactCard icon="layers">
				{#snippet kicker()}Collected in{/snippet}
				{#snippet title()}{#each fact.items as item, i (i)}{i > 0 ? ', ' : ''}<span class="p-collected-in h-cite">{@render work(item)}</span>{/each}{/snippet}
			</FactCard>
		{:else if fact.kind === 'issue'}
			<FactCard icon={fact.repository.url.startsWith('https://github.com/') ? 'github' : 'issue'}>
				{#snippet kicker()}Issue on{/snippet}
				{#snippet title()}<a href={fact.repository.url}>{fact.repository.name}</a>{/snippet}
			</FactCard>
		{/if}
	{/each}
</div>

<style>
	.post-facts:empty {
		display: none;
	}

	.ingredients {
		padding-left: var(--space-5);
	}

	.ingredients li + li {
		margin-top: var(--space-1);
	}

	.post-facts :global(.rsvp--yes .fact-kicker) {
		color: var(--text-primary);
	}
</style>
