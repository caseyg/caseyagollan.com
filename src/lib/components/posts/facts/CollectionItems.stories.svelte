<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import CollectionItems from './CollectionItems.svelte';

	const { Story } = defineMeta({ title: 'Posts/CollectionItems', component: CollectionItems });
	const names = ['Measure Map', 'Wind energy used to mine cryptocurrency', 'ThinkUp', '“Beaker is a client and a server rolled into one”', 'Ethnograph 6.0', 'Inflatable Cobblestones', 'Neopets', 'Weiser’s calm technology'];
	const words = names.map((name, i) => ({ name, url: `https://example.com/${i}`, authors: i === 2 ? ['Gina Trapani'] : [] }));
	const swatch = (hue: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><rect width="4" height="3" fill="hsl(${hue} 45% 65%)"/><circle cx="2" cy="1.5" r="1" fill="hsl(${hue + 40} 50% 45%)"/></svg>`)}`;
	const pictures = words.map((item, i) => (i % 4 === 3 ? item : { ...item, photo: swatch(i * 47) }));
</script>

<!-- A channel with pictures: an item without one is a tile of its words. -->
<Story name="Pictures" args={{ items: pictures }} />
<Story name="Words" args={{ items: words }} />
<!-- On a card in a feed. -->
<Story name="Cut short" args={{ items: pictures, limit: 4, href: '#' }} />
<Story name="Words, cut short" args={{ items: words, limit: 4, href: '#' }} />
