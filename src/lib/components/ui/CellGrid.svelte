<script lang="ts">
	import ChartTip, { roomAbove } from './ChartTip.svelte';

	interface Cell {
		/** How much it holds: drawn darker for more. */
		value: number;
		/** Said in the tooltip: "Sunday, March 3". */
		label: string;
		/** Where pressing it goes. */
		href?: string;
		/** What it counts, by name. */
		tip?: { items: { icon?: string; text: string }[]; more: number };
		/** Drawn as an outline only. */
		hollow?: boolean;
		/** Drawn with a ring around it, as the busiest. */
		ringed?: boolean;
	}

	interface Row {
		/** Said at the start of the row. */
		label?: string;
		/** A place left `undefined` has no square, such as the 30th of February. */
		cells: (Cell | undefined)[];
		/** A word or two at the end of the row. */
		note?: string;
	}

	interface Props {
		/** Names the grid: its visible title. Leave out where a heading already names it. */
		title?: string;
		/** Names the grid for assistive technology. */
		label: string;
		rows: Row[];
		/** Marks under the columns, by column. */
		ticks?: { at: number; label: string }[];
		/** What a value counts, said in the tooltip after it: "posts". Leave out to say no figure. */
		unit?: string;
		/** The row picked, counted from 0, or several: their labels stand out and the other rows step back. */
		picked?: number | number[];
		/** Makes rows something to pick: each label is a button, and pressing a square with nowhere to go picks its row. */
		onpick?: (row: number) => void;
		/** Where a row's note goes, such as a search for the word it is. */
		wordHref?: (word: string) => string;
		/** Takes a plain press on a note, in place of following its link. */
		onword?: (word: string) => void;
	}

	let { title, label, rows, ticks = [], unit, picked, onpick, wordHref, onword }: Props = $props();

	function press(event: MouseEvent, word: string) {
		if (!onword || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onword(word);
	}
	const isPicked = (row: number) => (Array.isArray(picked) ? picked.includes(row) : picked === row);

	const columns = $derived(Math.max(1, ...rows.map((row) => row.cells.length)));
	const labelled = $derived(rows.some((row) => row.label));
	const noted = $derived(rows.some((row) => row.note));
	const most = $derived(Math.max(1, ...rows.flatMap((row) => row.cells.map((cell) => cell?.value ?? 0))));
	/** Four strengths of the ink; the square root keeps one post visible beside a busy day. */
	const level = (value: number) => (value <= 0 ? 0 : Math.min(4, 1 + Math.floor(3 * Math.sqrt(value / most) + 0.0001)));
	const count = (value: number) => `${value.toLocaleString('en-US')} ${unit === 'posts' && value === 1 ? 'post' : unit}`;

	// The square being read: under the pointer, or reached with the arrow keys.
	let active = $state<{ row: number; column: number } | undefined>();
	let grid: HTMLElement | undefined = $state();
	let chosen = false;
	const cellAt = (at: { row: number; column: number } | undefined) => (at ? rows[at.row]?.cells[at.column] : undefined);
	const shown = $derived(cellAt(active));

	function point(event: PointerEvent) {
		const target = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
		if (!target) return;
		const [row, column] = target.dataset.at!.split(':').map(Number);
		// A tap that chooses a square only says what it is; the tap after it goes.
		if (event.type === 'pointerdown') chosen = event.pointerType === 'touch' && (active?.row !== row || active?.column !== column);
		active = { row, column };
	}
	function go(event: MouseEvent) {
		if (chosen) event.preventDefault();
		chosen = false;
	}
	function pick(event: MouseEvent) {
		const target = (event.target as HTMLElement).closest<HTMLElement>('[data-at]');
		if (!onpick || !target || target instanceof HTMLAnchorElement) return;
		onpick(+target.dataset.at!.split(':')[0]);
	}
	function step(event: KeyboardEvent) {
		if (event.key === 'Escape') active = undefined;
		if (event.key === 'Enter' && shown?.href) {
			grid?.querySelector<HTMLAnchorElement>(`[data-at="${active!.row}:${active!.column}"]`)?.click();
			return;
		}
		if (event.key === 'Enter' && active && onpick && event.target === grid) {
			onpick(active.row);
			return;
		}
		const moves: Record<string, [number, number]> = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
		const move = moves[event.key];
		if (!move || !rows.length) return;
		event.preventDefault();
		let at = active ?? { row: 0, column: -1 };
		// Step over places with no square.
		for (let tries = 0; tries < columns * rows.length; tries++) {
			at = { row: Math.min(rows.length - 1, Math.max(0, at.row + move[0])), column: Math.min(columns - 1, Math.max(0, at.column + move[1])) };
			if (cellAt(at)) break;
		}
		if (cellAt(at)) active = at;
	}
	const leave = (event: PointerEvent) => {
		if (event.pointerType !== 'touch') active = undefined;
	};
	$effect(() => {
		if (active === undefined) return;
		const away = (event: PointerEvent) => {
			if (!grid?.contains(event.target as Node)) active = undefined;
		};
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});
	// Where the square being read is across the grid, as a share of the squares' own width.
	const place = $derived(active ? ((active.column + 0.5) / columns) * 100 : 0);
</script>

<!--
	Squares in rows, each shaded by how much it holds in four strengths of the one ink: a year as a row
	per month and a square per day, a week as a row per day and a square per hour, or anything laid out
	in order. Pointing at a square (or the arrow keys, once focused) names it and what it counts;
	pressing it (or Enter) follows its `href`, and on a touch screen the first tap names, the second
	goes. A hollow square is an outline only (a day to come, a picture with no description); a ringed
	one stands out as the busiest. The same is listed in a hidden table for assistive technology.
-->
<figure class="cell-grid">
	{#if title}<figcaption>{title}</figcaption>{/if}
	<div class="frame" class:labelled class:noted class:picking={picked !== undefined}>
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="grid"
			role="group"
			aria-label={label}
			tabindex="0"
			bind:this={grid}
			style:--columns={columns}
			onpointermove={point}
			onpointerdown={point}
			onpointerleave={leave}
			onclick={pick}
			onkeydown={step}
			onblur={() => (active = undefined)}
		>
			{#each rows as row, r (r)}
				{#if labelled && onpick}
					<button type="button" class="row-label" class:picked={isPicked(r)} aria-pressed={isPicked(r)} onclick={() => onpick(r)}>{row.label ?? ''}</button>
				{:else if labelled}
					<span class="row-label" aria-hidden="true">{row.label ?? ''}</span>
				{/if}
				{#each Array.from({ length: columns }, (_, c) => row.cells[c]) as cell, c (c)}
					{#if !cell}
						<span class="none"></span>
					{:else if cell.href}
						<a class="cell level-{level(cell.value)}" class:hollow={cell.hollow} class:ringed={cell.ringed} class:back={picked !== undefined && !isPicked(r)} class:active={active?.row === r && active?.column === c} href={cell.href} tabindex="-1" aria-hidden="true" data-at="{r}:{c}" onclick={go}></a>
					{:else}
						<span class="cell level-{level(cell.value)}" class:hollow={cell.hollow} class:ringed={cell.ringed} class:back={picked !== undefined && !isPicked(r)} class:pickable={!!onpick} class:active={active?.row === r && active?.column === c} data-at="{r}:{c}"></span>
					{/if}
				{/each}
				{#if noted}<span class="row-note">{#if row.note && wordHref}<a href={wordHref(row.note)} onclick={(event) => press(event, row.note ?? '')}>{row.note}</a>{:else}{row.note ?? ''}{/if}</span>{/if}
			{/each}
			{#if shown && active}
				<div class="tip" use:roomAbove={active} style:--above="{100 - (100 * active.row) / rows.length}%" style:--below="{(100 * (active.row + 1)) / rows.length}%" style:left={place > 50 ? undefined : `${place}%`} style:right={place > 50 ? `${100 - place}%` : undefined}>
					<ChartTip title={shown.label} items={shown.tip?.items} more={shown.tip?.more ?? 0}>
						{#if unit && !shown.hollow}<span>{count(shown.value)}</span>{/if}
					</ChartTip>
				</div>
			{/if}
		</div>
		{#if ticks.length}
			<div class="ticks" aria-hidden="true" style:--columns={columns}>
				{#each ticks as tick (tick.at)}<span style:left="{(100 * tick.at) / columns}%">{tick.label}</span>{/each}
			</div>
		{/if}
	</div>
	<div class="visually-hidden"><table>
		<caption>{label}</caption>
		<tbody>
			{#each rows as row, r (r)}
				{#each row.cells as cell, c (c)}
					{#if cell && (cell.value || cell.href)}
						<tr><th scope="row">{#if cell.href}<a href={cell.href}>{cell.label}</a>{:else}{cell.label}{/if}</th><td>{unit ? count(cell.value) : cell.hollow ? '–' : '✓'}</td></tr>
					{/if}
				{/each}
			{/each}
		</tbody>
	</table></div>
</figure>

<style>
	.cell-grid {
		--ink: var(--chart-ink);
		margin: 0;
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
	}

	figcaption {
		margin-bottom: var(--space-3);
		color: var(--text-primary);
		font-size: var(--fs-sm);
		font-weight: var(--fw-medium);
	}

	.frame.labelled {
		--label: 2.25rem;
	}

	.grid {
		position: relative;
		display: grid;
		grid-template-columns: var(--label, 0) repeat(var(--columns), minmax(0, 1fr));
		gap: 2px;
		touch-action: pan-y;
	}

	.frame:not(.labelled) .grid {
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	}

	.frame.noted .grid {
		grid-template-columns: var(--label, 0) repeat(var(--columns), minmax(0, 1fr)) minmax(0, var(--note, 4.75rem));
	}

	.row-note {
		align-self: center;
		overflow: hidden;
		padding-inline-start: var(--space-2);
		color: var(--text-secondary);
		font-size: var(--fs-2xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	button.row-label {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
		text-align: start;
		cursor: pointer;
	}

	button.row-label:hover,
	button.row-label.picked {
		color: var(--text-primary);
	}

	button.row-label.picked {
		font-weight: var(--fw-semibold, 600);
	}

	button.row-label:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 1px;
		border-radius: 2px;
	}

	.cell.pickable {
		cursor: pointer;
	}

	/* Rows not picked step back, so the picked one reads as the year in hand. */
	.cell.back {
		opacity: 0.45;
	}

	.grid:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--space-1);
	}

	.row-label {
		align-self: center;
		color: var(--text-muted);
		font-size: var(--fs-2xs);
	}

	.cell,
	.none {
		aspect-ratio: 1;
		min-width: 0;
		border-radius: 2px;
	}

	.cell {
		display: block;
		background: color-mix(in srgb, var(--ink) 7%, transparent);
	}

	.level-1 { background: color-mix(in srgb, var(--ink) 30%, transparent); }
	.level-2 { background: color-mix(in srgb, var(--ink) 52%, transparent); }
	.level-3 { background: color-mix(in srgb, var(--ink) 76%, transparent); }
	.level-4 { background: var(--ink); }

	.cell.hollow {
		background: transparent;
		box-shadow: inset 0 0 0 1px var(--border-strong);
	}

	.cell.ringed {
		outline: 1.5px solid var(--text-primary);
		outline-offset: 1px;
	}

	.cell.active {
		box-shadow: 0 0 0 1.5px var(--text-primary);
	}

	.tip {
		position: absolute;
		bottom: calc(var(--above) + var(--space-1));
		z-index: 1;
		pointer-events: none;
	}

	.tip:global(.below) {
		top: calc(var(--below) + var(--space-1));
		bottom: auto;
	}

	.ticks {
		position: relative;
		height: 1.25rem;
		margin-top: var(--space-1);
		margin-inline-start: calc(var(--label, 0px) + 2px);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.ticks > span {
		position: absolute;
	}

	.row-note a {
		color: inherit;
		text-decoration: none;
	}

	.row-note a:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}
</style>
