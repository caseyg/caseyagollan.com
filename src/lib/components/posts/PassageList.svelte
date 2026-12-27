<script lang="ts">
	import { onMount } from 'svelte';
	import { passagesByYear, textFragment, type PassageGroup } from '$lib/passages';

	interface Props {
		/** Passages by the post they are in, newest first. */
		groups: readonly PassageGroup[];
	}

	let { groups }: Props = $props();

	const years = $derived(passagesByYear(groups));

	// The built page links to the posts; running, each link also names its words, so the post opens at them.
	let running = $state(false);
	onMount(() => { running = true; });

	const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
	const day = (date: string) => (/^\d{4}-\d{2}-\d{2}/.test(date) ? DAY.format(new Date(`${date.slice(0, 10)}T12:00:00Z`)) : '');
</script>

<!--
	Words lifted out of posts, for the lens pages: a year's posts under its heading, each post's day
	and whose words they are at the side, and its passages set as a list. A passage opens its post at
	those words. A blockquote is drawn as one; words marked as an AI's keep its mark.
-->
<div class="passage-list">
	{#each years as { year, groups } (year)}
		<section>
			<h2>{year}</h2>
			{#each groups as group, i (`${group.href} ${i}`)}
				<div class="post">
					<a class="source" href={group.href}>
						<time datetime={group.date}>{day(group.date)}</time>
						{#if group.from}<span class="from">{group.from}</span>{/if}
					</a>
					<ul>
						{#each group.passages as passage, i (i)}
							<li>
								<a class="passage" class:block={passage.block} href="{group.href}{running ? textFragment(passage.text) : ''}" data-sveltekit-reload>
									{#if passage.ai !== undefined}<ai by={passage.ai || undefined}>{passage.text}</ai>{:else}{passage.text}{/if}
								</a>
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</section>
	{/each}
</div>

<style>
	/* Long lists draw only what is on screen. */
	section { content-visibility: auto; contain-intrinsic-size: auto 60rem; }
	section + section { margin-top: var(--space-5); }
	h2 { margin: 0 0 var(--space-3); color: var(--text-muted); font-size: var(--fs-xs); font-weight: var(--fw-medium); font-variant-numeric: tabular-nums; }
	.post { display: grid; grid-template-columns: 6.5rem minmax(0, 1fr); gap: var(--space-1) var(--space-4); padding-block: var(--space-3); border-top: 1px solid var(--border); }
	.source { display: flex; flex-direction: column; color: var(--text-muted); font-size: var(--fs-xs); line-height: var(--lh-normal); text-decoration: none; overflow-wrap: anywhere; }
	/* On the first passage's line. */
	time { font-variant-numeric: tabular-nums; line-height: calc(var(--fs-md) * var(--lh-snug)); }
	.source:hover { color: var(--text-primary); }
	ul { display: flex; flex-direction: column; gap: var(--space-2); margin: 0; padding: 0; list-style: none; }
	.passage { color: inherit; font-size: var(--fs-md); line-height: var(--lh-snug); text-decoration: none; white-space: pre-line; overflow-wrap: anywhere; }
	.passage:hover { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 0.2em; }
	.passage.block { display: block; padding-inline-start: var(--space-3); border-inline-start: 2px solid var(--border); }
	@media (max-width: 40rem) {
		.post { grid-template-columns: minmax(0, 1fr); }
		.source { flex-direction: row; align-items: baseline; gap: var(--space-2); }
	}
</style>
