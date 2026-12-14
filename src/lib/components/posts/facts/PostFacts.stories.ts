import type { Meta, StoryObj } from '@storybook/sveltekit';
import PostFacts from './PostFacts.svelte';
import { postTypeExamples as examples } from '$lib/storybook/fixtures';

/**
 * Each post type's structured details, as its page and its card in a feed both draw them. One `FactCard`
 * shape throughout: a mark, a kicker saying what was done, a title, lines.
 */
const meta = { title: 'Posts/PostFacts', component: PostFacts, args: { post: examples.event } } satisfies Meta<typeof PostFacts>;
export default meta;
type Story = StoryObj<typeof meta>;

/** An h-event: a calendar page, the time where it happens, and its venue. */
export const Event: Story = {};
/** The RSVP Casey posted on 2026-12-14: the event named by the post's own link to it. */
export const RSVP: Story = {
	args: {
		post: {
			...examples.rsvp,
			inReplyTo: 'https://ala-events.zoom.us/webinar/register/WN_KGGnopOgTBa15Zb8jIyGFA#/registration',
			content: '[Radical Approaches to Radical Materials: Zine Cataloging in Action](https://ala-events.zoom.us/webinar/register/WN_KGGnopOgTBa15Zb8jIyGFA#/registration):'
		}
	}
};
/** An RSVP whose event is known only by its address. */
export const RSVPMaybe: Story = { name: 'RSVP, maybe, unnamed event', args: { post: { ...examples.rsvp, properties: { rsvp: ['maybe'] } } } };
export const Checkin: Story = { args: { post: examples.checkin } };
/** A venue is the h-card itself: its title is the post's, so the card holds its site and address. */
export const Venue: Story = { args: { post: examples.venue } };
/** A note posted from somewhere, with coordinates linked to a map. */
export const Location: Story = { args: { post: examples.note } };
export const Read: Story = { args: { post: examples.read } };
export const Watch: Story = { args: { post: examples.watch } };
export const Listen: Story = { args: { post: examples.listen } };
export const Play: Story = { args: { post: examples.play } };
export const Jam: Story = { args: { post: examples.jam } };
export const Review: Story = { args: { post: examples.review } };
export const Recipe: Story = { args: { post: examples.recipe } };
/** One card per leg, each with its departure day. */
export const Itinerary: Story = { args: { post: examples.itinerary } };
export const Exercise: Story = { args: { post: examples.exercise } };
export const Food: Story = { args: { post: examples.food } };
export const Drink: Story = { args: { post: examples.drink } };
export const Collection: Story = { args: { post: examples.collection } };
export const Issue: Story = { args: { post: examples.issue } };
/** A long event name and a place with a long address, on a phone. */
export const LongContent: Story = {
	name: 'Long content',
	args: {
		post: { ...examples.event, properties: { ...examples.event.properties, end: ['2026-12-18T17:00:00-05:00'], location: [{ type: ['h-card'], properties: { name: ['The Brooklyn Public Library, Central Library, Dweck Center for Contemporary Culture'], 'street-address': ['10 Grand Army Plaza'], locality: ['Brooklyn'], region: ['NY'], 'country-name': ['United States'] } }] } }
	},
	globals: { viewport: { value: 'mobile1' } }
};
