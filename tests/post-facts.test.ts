import { expect, test } from 'bun:test';
import { postFacts, postHeadline, when, place } from '../src/lib/post-facts';
import { postTypeExamples as examples } from '../src/lib/storybook/fixtures';
import type { Post } from '../src/lib/posts-types';

const base: Post = { slug: 's', type: 'note', date: '2026-12-14T14:38:52-05:00', content: '', filePath: '' };

test('an RSVP names its event from the post’s own link to it', () => {
 const url = 'https://ala-events.zoom.us/webinar/register/WN_KGG#/registration';
 const post: Post = { ...base, type: 'rsvp', inReplyTo: url, content: `[Zine Cataloging in Action](${url}):\n\n> Zine librarians…`, properties: { rsvp: ['yes'] } };
 expect(postFacts(post)).toEqual([{ kind: 'rsvp', answer: 'yes', label: 'Going', event: { url, name: 'Zine Cataloging in Action', site: 'ala-events.zoom.us' } }]);
 expect(postHeadline(post)).toBe('Going to Zine Cataloging in Action');
});

test('an RSVP with no name for its event falls back to the site', () => {
 const [fact] = postFacts(examples.rsvp);
 expect(fact).toMatchObject({ kind: 'rsvp', label: 'Going', event: { name: 'example.org', site: 'example.org' } });
});

test('times keep the clock where they happen', () => {
 expect(when('2026-12-16T13:00:00-06:00')).toEqual({ value: '2026-12-16T13:00:00-06:00', weekday: 'Wed', month: 'Dec', day: '16', year: '2026', time: '1:00 PM', offset: 'UTC−6' });
 expect(when('2026-12-16')).toMatchObject({ day: '16', time: '', offset: '' });
 expect(when('soon')).toBeUndefined();
});

test('an event has its times and place, and its place is not repeated as a location', () => {
 const post: Post = { ...base, type: 'event', microformatType: 'h-event', title: 'IndieWebCamp', properties: { start: ['2026-12-16T13:00:00-05:00'], end: ['2026-12-16T17:00:00-05:00'], location: [{ type: ['h-card'], properties: { name: ['The Strand'] } }] } };
 const facts = postFacts(post);
 expect(facts).toHaveLength(1);
 expect(facts[0]).toMatchObject({ kind: 'event', start: { time: '1:00 PM' }, end: { time: '5:00 PM' }, place: { name: 'The Strand' } });
});

test('places link a map only for real coordinates', () => {
 expect(place('geo:40.7,-73.9')?.map).toContain('mlat=40.7');
 expect(place('geo:95,-73.9')?.map).toBeUndefined();
 expect(place({ properties: { name: ['Hungry Ghost'], locality: ['Brooklyn'] } })).toMatchObject({ name: 'Hungry Ghost', address: [{ key: 'locality', value: 'Brooklyn' }] });
});

test('each structured type gives its facts', () => {
 expect(postFacts(examples.checkin)[0]).toMatchObject({ kind: 'place', property: 'checkin', place: { name: 'Hungry Ghost' } });
 expect(postFacts(examples.venue)[0]).toMatchObject({ kind: 'place', property: 'root', place: { address: [{ key: 'street-address' }, { key: 'locality' }, { key: 'region' }] } });
 expect(postFacts(examples.read)[0]).toMatchObject({ kind: 'cite', verb: 'Finished reading', work: { name: 'Piranesi', authors: ['Susanna Clarke'] } });
 expect(postFacts(examples.watch)[0]).toMatchObject({ kind: 'cite', verb: 'Watched' });
 expect(postFacts(examples.exercise)[0]).toMatchObject({ kind: 'exercise', activity: 'Run', distance: '5.2 km', duration: { label: '28 min 30 s' } });
 expect(postFacts(examples.recipe)[0]).toMatchObject({ kind: 'recipe', yield: '1 toast', ingredients: expect.arrayContaining(['1 ripe tomato']) });
 expect(postFacts(examples.collection)[0]).toMatchObject({ kind: 'collection', items: [{ name: 'Obsidian' }, { name: 'Are.na' }, { name: 'example.org/a-link' }] });
 expect(postFacts(examples.issue)[0]).toEqual({ kind: 'issue', repository: { url: 'https://github.com/caseyg/caseyagollan.com', name: 'caseyg/caseyagollan.com' } });
 expect(postFacts(examples.review)[0]).toMatchObject({ kind: 'review', item: { name: 'Hungry Ghost' }, rating: 4, best: 5 });
 expect(postFacts(examples.itinerary)[0]).toMatchObject({ kind: 'itinerary', legs: [{ origin: 'JFK', destination: 'SFO', departure: { time: '8:00 AM' } }, { transit: 'train' }] });
 expect(postFacts(examples.food)[0]).toEqual({ kind: 'food', property: 'ate', verb: 'Ate', name: 'Tomato toast' });
 expect(postFacts(examples.event)[0]).toMatchObject({ kind: 'event' });
 expect(postFacts(examples.note)).toMatchObject([{ kind: 'place', property: 'location', place: { name: 'Prospect Park' } }]);
 expect(postFacts(base)).toEqual([]);
});

test('headlines name posts that have no title', () => {
 expect(postHeadline(examples.checkin)).toBe('Checked in at Hungry Ghost');
 expect(postHeadline(examples.read)).toBe('Finished reading Piranesi');
 expect(postHeadline(examples.itinerary)).toBe('JFK to Palo Alto');
 expect(postHeadline(examples.recipe)).toBe('Tomato toast');
 expect(postHeadline(base)).toBeUndefined();
});
