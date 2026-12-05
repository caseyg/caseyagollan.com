<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TelescopeEditor from './TelescopeEditor.svelte';
	import Button from '../ui/Button.svelte';

	const { Story } = defineMeta({ title: 'Site/TelescopeEditor', component: TelescopeEditor, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const text = `- 👋 Hi, I'm
- Casey!
  - Casey Gollan!
  - I
  - lead
    - lead a team building
    - [AI productivity platforms](https://example.com/platforms)
  - at IBM.
- Based in
- NYC.
  - NYC, ![The skyline at dusk](https://picsum.photos/seed/nyc/480/320) where I build things.
`;

	/** Stands in for the site's media: the picture stays in the page. */
	const upload = async (file: File) => { await new Promise((done) => setTimeout(done, 600)); return URL.createObjectURL(file); };
	const refuse = async () => { await new Promise((done) => setTimeout(done, 300)); throw new Error('File exceeds 25 MiB'); };

	let editor = $state<ReturnType<typeof TelescopeEditor>>();
</script>

<!--
	The outline and the text as visitors get it, side by side. Drop or paste a picture into the
	outline and it goes in where it was let go; paste an address over selected words to link them.
-->
<Story asChild name="Editor">
	<div style="padding: var(--space-5)"><TelescopeEditor value={text} {upload} /></div>
</Story>

<!-- The page's bar holds the buttons; here two stand in for it. -->
<Story asChild name="With the bar's buttons">
	<div style="padding: var(--space-5)">
		<p style="display: flex; gap: var(--space-1)">
			<Button variant="icon" icon="link" label="Link" onclick={() => editor?.addLink()} />
			<Button variant="icon" icon="image" label="Add picture" onclick={() => editor?.choosePicture()} />
		</p>
		<TelescopeEditor bind:this={editor} value={text} {upload} />
	</div>
</Story>

<!-- Where pictures can't be kept (a branch preview), nothing takes a drop. -->
<Story asChild name="Without pictures">
	<div style="padding: var(--space-5)"><TelescopeEditor value={text} /></div>
</Story>

<!-- Drop a picture to see what a refused upload says. -->
<Story asChild name="Upload refused">
	<div style="padding: var(--space-5)"><TelescopeEditor value={text} upload={refuse} /></div>
</Story>

<Story asChild name="Empty">
	<div style="padding: var(--space-5)"><TelescopeEditor {upload} /></div>
</Story>

<!-- One at a time, switched above. -->
<Story asChild name="On a phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div style="padding: var(--space-4)"><TelescopeEditor value={text} {upload} /></div>
</Story>
