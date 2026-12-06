<script lang="ts">
	import { ABOUT_LIMITS, type HomeLink } from '$lib/home-about';
	import { Button, TextField } from '$lib/components/ui';

	interface Props {
		bio?: string;
		links?: HomeLink[];
	}

	let { bio = $bindable(''), links = $bindable([]) }: Props = $props();

	const add = () => (links = [...links, { label: '', href: '' }]);
	const remove = (index: number) => (links = links.filter((_, at) => at !== index));

	function move(index: number, by: number) {
		const next = [...links];
		const [link] = next.splice(index, 1);
		next.splice(index + by, 0, link);
		links = next;
	}
</script>

<!-- The h-card's bio and its rel=me links, as fields: each link a name and an address, in the order shown. -->
<div class="fields">
	<TextField label="Bio" multiline rows={2} maxlength={ABOUT_LIMITS.bio} bind:value={bio} />
	<ul class="links" aria-label="Links">
		{#each links as link, index (index)}
			<li>
				<TextField label="Name" hideLabel placeholder="Name" maxlength={ABOUT_LIMITS.label} bind:value={link.label} />
				<TextField label="Address" hideLabel placeholder="https://" type="url" inputmode="url" autocapitalize="off" spellcheck="false" bind:value={link.href} />
				<span class="tools">
					<Button variant="icon" size="sm" icon="chevron-up" label="Move {link.label || 'link'} up" disabled={index === 0} onclick={() => move(index, -1)} />
					<Button variant="icon" size="sm" icon="chevron" label="Move {link.label || 'link'} down" disabled={index === links.length - 1} onclick={() => move(index, 1)} />
					<Button variant="icon" size="sm" icon="trash" label="Remove {link.label || 'link'}" onclick={() => remove(index)} />
				</span>
			</li>
		{/each}
	</ul>
	{#if links.length < ABOUT_LIMITS.links}<Button size="sm" icon="plus" onclick={add}>Add link</Button>{/if}
</div>

<style>
	.fields {
		font-size: var(--fs-sm);
	}

	.fields :global(.text-field) {
		margin: 0;
	}

	.links {
		display: grid;
		gap: var(--space-2);
		margin: var(--space-3) 0;
		padding: 0;
		list-style: none;
	}

	.links li {
		display: grid;
		grid-template-columns: minmax(6rem, 1fr) minmax(0, 2fr) auto;
		gap: var(--space-2);
		align-items: center;
	}

	.tools {
		display: flex;
	}

	@media (max-width: 480px) {
		.links li {
			grid-template-columns: 1fr auto;
		}

		.links li :global(.text-field:nth-child(2)) {
			grid-row: 2;
			grid-column: 1 / -1;
		}
	}
</style>
