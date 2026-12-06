<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TelescopicText from './TelescopicText.svelte';

	const { Story } = defineMeta({ title: 'Primitives/TelescopicText', component: TelescopicText, tags: ['!autodocs'] });

	const tea = `
- I made
- tea.
  - a pot of
  - tea,
    - green tea,
      - [sencha](https://en.wikipedia.org/wiki/Sencha),
  - and drank it
  - outside.
    - on the steps, ![A cup of tea on a stone step](https://picsum.photos/seed/tea/480/320) watching the street.
`;

	let edited = $state(tea.trimStart());
</script>

<!-- Words on blue unfold when pressed (or with Enter or Space), once, into longer wording that may hold more. -->
<Story asChild name="Folded">
	<div style="max-width: 32rem; font-size: var(--fs-xl); font-weight: 100;"><TelescopicText source={tea} /></div>
</Story>

<!-- Everything open: links are live and pictures sit in the line where they were written. -->
<Story asChild name="Unfolded, with a link and a picture">
	<div style="max-width: 32rem; font-size: var(--fs-xl); font-weight: 100;"><TelescopicText source={tea} unfolded /></div>
</Story>

<!-- A link to a page that is also on this site opens here: a cag.wiki page in the wiki browser. -->
<Story asChild name="A link that opens on this site">
	<div style="max-width: 32rem; font-size: var(--fs-xl); font-weight: 100;"><TelescopicText source={'- Notes are kept in [the wiki](https://cag.wiki/Design).'} localHref={(href) => (href.startsWith('https://cag.wiki/') ? '/wiki/design' : null)} /></div>
</Story>

<!-- An address that isn't the web's, or a picture from somewhere odd, stays as it was written. -->
<Story asChild name="Addresses that aren't allowed">
	<div style="max-width: 32rem; font-size: var(--fs-xl); font-weight: 100;"><TelescopicText source={'- A [link](javascript:alert(1)) and a ![picture](data:image/png;base64,AAAA) left as words.'} /></div>
</Story>

<!--
	Editable: every line is a text box, and a fold opens and closes by the + after it. The line with
	the link shows as written while it is being edited. The list as it stands is printed below.
-->
<Story asChild name="Editable">
	<div style="max-width: 32rem; font-size: var(--fs-xl); font-weight: 100;">
		<TelescopicText source={edited} editable onchange={(next) => (edited = next)} />
		<pre style="margin-top: var(--space-5); font-size: var(--fs-xs); font-weight: 400; white-space: pre-wrap;">{edited}</pre>
	</div>
</Story>

<Story asChild name="On a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="font-size: 5vw; font-weight: 100;"><TelescopicText source={tea} unfolded /></div>
</Story>
