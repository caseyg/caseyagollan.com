<script lang="ts">
	/** Living reference for the tokens in `src/app.css`. Values are read from the page, so this never drifts. */
	import { AI_GENERAL, AI_MODELS } from '$lib/authorship';

	let { section }: { section: 'color' | 'type' | 'space' | 'authorship' } = $props();

	const colors = [
		['--bg-primary', 'Ground. The whole site sits on one flat gray.'],
		['--accent', 'Actions, selection, and the current item.'],
		['--accent-hover', 'Hover and pressed state of a blue action.'],
		['--segment', 'Resting segment of the pinned navigation: places you can go.'],
		['--segment-hover', 'A navigation segment under the pointer.'],
		['--segment-current', 'The segment for where you are, or the choice in effect.'],
		['--text-primary', 'Body copy, titles, and anything interactive.'],
		['--text-secondary', 'Summaries and supporting copy.'],
		['--text-muted', 'Metadata, captions, hints.'],
		['--surface-1', 'Resting fill for tags and callouts.'],
		['--surface-2', 'Hover fill on quiet controls.'],
		['--surface-3', 'Selected quiet controls, count badges.'],
		['--surface-sunken', 'Inputs, code blocks, error callouts.'],
		['--diff-added', 'What accepting a proposed change adds.'],
		['--diff-changed', 'What it changes.'],
		['--diff-changed-ink', 'Words on what it changes.'],
		['--diff-removed', 'What it removes, struck through.'],
		['--border-subtle', 'Hairlines between items in a list.'],
		['--border', 'Card outlines and section rules.'],
		['--border-strong', 'Inputs, secondary buttons, quote bars.']
	];

	const sizes = [
		['--fs-3xl', 'Display', 'Standalone page titles'],
		['--fs-2xl', 'Title', 'A post on its own page'],
		['--fs-xl', 'Section', 'Page sections, headings in prose'],
		['--fs-lg', 'Subtitle', 'Post titles in a feed, pills'],
		['--fs-md', 'Reading', 'Post body at desktop widths'],
		['--fs-base', 'Base', 'Cards, forms, body on small screens'],
		['--fs-sm', 'Small', 'Captions, back links, hints'],
		['--fs-xs', 'Meta', 'Post metadata, date pills, counts'],
		['--fs-2xs', 'Micro', 'Dense admin views only']
	];

	const weights = [
		['100', 'Thin', 'Homepage telescopic text'],
		['--fw-light', 'Light', 'Homepage long-form sections'],
		['--fw-regular', 'Regular', 'Body copy, display titles'],
		['--fw-medium', 'Medium', 'Pills, buttons, section headings'],
		['--fw-semibold', 'Semibold', 'Post titles, names, strong']
	];

	const spaces = ['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6', '--space-7'];

	const radii = [
		['--radius-none', 'Edges where two controls join into one group'],
		['--radius-sm', 'Pills, chips, buttons, inputs, media'],
		['--radius-md', 'Images and previews inside cards'],
		['--radius-lg', 'Cards'],
		['--radius-full', 'Avatars, count badges']
	];

	let resolved: Record<string, string> = $state({});
	$effect(() => {
		const style = getComputedStyle(document.documentElement);
		const names = [...colors, ...sizes, ...weights, ...radii].map(([name]) => name).concat(spaces);
		resolved = Object.fromEntries(names.filter((n) => n.startsWith('--')).map((n) => [n, style.getPropertyValue(n).trim()]));
	});
</script>

<div class="foundations">
	{#if section === 'color'}
		<p class="intro">Three ideas: a gray ground, white ink at three strengths, and one blue reserved for things you can act on. In the pinned navigation the lighter blue is somewhere you can go and the full blue is where you are; a page's own trail, opposite it, is the ground colour with a gray outline; anything inside the page that only labels content stays gray. Everything else is white or black at low opacity, so it stays in key with the ground.</p>
		<ul class="swatches">
			{#each colors as [name, use] (name)}
				<li>
					<span class="swatch" style:background="var({name})"></span>
					<span><code>{name}</code><small>{resolved[name]}</small></span>
					<span class="use">{use}</span>
				</li>
			{/each}
		</ul>
	{:else if section === 'authorship'}
		<p class="intro">Casey's words are the white ones. Words an AI wrote are wrapped in <code class="inline">&lt;ai&gt;</code> and set in a face and colour of their own; <code class="inline">&lt;ai by="Claude"&gt;</code> says which, and a model on this list takes its maker's. Claude and ChatGPT load their faces from the site’s Cloudflare R2 bucket. The swatch is the maker's colour as given; a colour too close to the gray ground to read is lightened for the words. The list is <code class="inline">AI_MODELS</code> in <code class="inline">src/lib/authorship.ts</code>, with a rule for each under <code class="inline">ai</code> in <code class="inline">src/app.css</code>.</p>
		<p class="intro">Whatever their look, an AI's words are a little out of focus until pointed at, focused or tapped, and then say whose they are: the maker and the model as the mark names it.</p>
		<ul class="authors">
			<li>
				<span><strong>Casey</strong><small>no mark</small></span>
				<span><code>--font-sans</code><code>--text-primary</code></span>
				<span class="said">I wrote this sentence myself, and I mean it.</span>
			</li>
			{#each AI_MODELS as model (model.id)}
				<li>
					<span><strong>{model.name}</strong><small>{model.maker} · by holds {model.match.map((word) => `“${word}”`).join(' or ')}</small></span>
					<span><code>{model.font}</code><small>{model.own ? `${model.own} · fallback: ${model.face}` : model.face}</small><code>{model.color}</code><small class="brand"><span class="chip" style:background={model.brand}></span>{model.brand}</small></span>
					<span class="said"><ai by={model.name}>A model wrote this sentence, with <strong>bold</strong>, <em>italics</em> and a <a href="https://example.com">link</a>.</ai></span>
				</li>
			{/each}
			<li>
				<span><strong>Another AI</strong><small>any other by, or none</small></span>
				<span><code>{AI_GENERAL.font}</code><small>{AI_GENERAL.face}</small><code>{AI_GENERAL.color}</code></span>
				<span class="said"><ai>A model wrote this sentence, with <strong>bold</strong>, <em>italics</em> and a <a href="https://example.com">link</a>.</ai></span>
			</li>
		</ul>
		<p class="said mixed">I started this paragraph. <ai by="Claude Fable 5.2">Claude carried it on for a sentence,</ai> <ai by="ChatGPT">ChatGPT added a clause,</ai> <ai by="Gemini">Gemini another,</ai> <ai by="GLM">GLM a fourth,</ai> <ai by="DeepSeek">DeepSeek a fifth,</ai> <ai>and a model nobody named finished the thought.</ai> The last word is mine.</p>
		<ul class="scale" aria-label="R2 web font specimens">
			{#each ['Anthropic Serif', 'Anthropic Sans', 'Anthropic Mono', 'OpenAI Sans'] as family (family)}
				<li>
					<span class="sample" style:font-family={'"' + family + '"'}>{family}</span>
					<span style:font-family={'"' + family + '"'}>
						<span style:font-weight="400">Regular</span>
						<span style:font-weight="500">Medium</span>
						<span style:font-weight="600">Semibold</span>
						{#if family !== 'OpenAI Sans'}<em>Italic</em>{/if}
					</span>
				</li>
			{/each}
		</ul>
	{:else if section === 'type'}
		<p class="intro">One family, FF Dagny, across a nine-step scale. Size and weight carry hierarchy; color only steps down for metadata. Large sizes tighten slightly, small uppercase labels open up, and numerals are tabular wherever they line up in columns.</p>
		<ul class="scale">
			{#each sizes as [name, label, use] (name)}
				<li>
					<span class="sample" style:font-size="var({name})">{label}</span>
					<span><code>{name}</code><small>{resolved[name]}</small></span>
					<span class="use">{use}</span>
				</li>
			{/each}
		</ul>
		<ul class="scale">
			{#each weights as [name, label, use] (name)}
				<li>
					<span class="sample" style:font-size="var(--fs-xl)" style:font-weight={name.startsWith('--') ? `var(${name})` : name}>{label}</span>
					<span><code>{name}</code><small>{resolved[name] ?? ''}</small></span>
					<span class="use">{use}</span>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="intro">Spacing steps roughly double. Corners are square on site chrome, barely eased on inline controls, and round only on cards and avatars.</p>
		<ul class="scale">
			{#each spaces as name (name)}
				<li>
					<span class="bar" style:width="var({name})"></span>
					<span><code>{name}</code><small>{resolved[name]}</small></span>
				</li>
			{/each}
		</ul>
		<ul class="radii">
			{#each radii as [name, use] (name)}
				<li>
					<span class="corner" style:border-radius="var({name})"></span>
					<code>{name}</code>
					<span class="use">{use}</span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.foundations {
		max-width: var(--measure-wide);
		font-size: var(--fs-base);
		line-height: var(--lh-normal);
	}

	.intro {
		max-width: var(--measure);
		margin: 0 0 var(--space-6);
		font-size: var(--fs-md);
		text-wrap: pretty;
	}

	ul {
		margin: 0 0 var(--space-7);
		padding: 0;
		list-style: none;
	}

	.swatches li,
	.scale li {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.4fr);
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-3) 0;
		border-top: 1px solid var(--border-subtle);
	}

	.swatches li {
		grid-template-columns: 3rem minmax(0, 1fr) minmax(0, 1.4fr);
	}

	.swatch {
		width: 3rem;
		height: 3rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}

	code {
		display: block;
		font-family: var(--font-mono);
		font-size: var(--fs-xs);
	}

	small {
		display: block;
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
	}

	.authors li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 2fr);
		align-items: center;
		gap: var(--space-4);
		padding: var(--space-3) 0;
		border-top: 1px solid var(--border-subtle);
	}

	.said {
		font-size: var(--fs-md);
		line-height: var(--lh-relaxed);
	}

	.said a {
		color: inherit;
		text-decoration: underline;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.chip {
		width: 0.85rem;
		height: 0.85rem;
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
	}

	.mixed {
		max-width: var(--measure);
	}

	code.inline {
		display: inline;
	}

	.use {
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.sample {
		line-height: 1.2;
		overflow: hidden;
		white-space: nowrap;
	}

	.bar {
		height: var(--space-4);
		background: var(--accent);
	}

	.radii {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr));
		gap: var(--space-5);
	}

	.radii li {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}

	.corner {
		width: 4rem;
		height: 4rem;
		border: 1px solid var(--border-strong);
		background: var(--surface-1);
	}
</style>
