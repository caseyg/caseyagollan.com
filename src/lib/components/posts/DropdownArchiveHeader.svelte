<script lang="ts">
	import type { Snippet } from 'svelte';
	import { PageHeader, type MenuOption } from '$lib/components/ui';
	import { postsCrumb, TAGS_CRUMB } from './trail';

	interface Props {
		current: string;
		currentIcon?: string;
		/** Sibling archives to switch to from the last segment. */
		options: MenuOption[];
		count?: number;
		countDescription?: string;
		actions?: Snippet;
		/** A small control pinned beside the trail, such as the archive's Subscribe menu. */
		pinned?: Snippet;
		/** Tags this one sits under, outermost first, as crumbs between Tags and it. */
		parents?: { name: string; href: string }[];
		/** A visible title and what goes with it, beneath the trail. */
		children?: Snippet;
	}

	let { current, currentIcon, options, count, countDescription, actions, pinned, parents = [], children }: Props = $props();
</script>

<PageHeader
	trail={[postsCrumb(), TAGS_CRUMB, ...parents.map((parent) => ({ label: `#${parent.name}`, href: parent.href })), { label: current, href: '', icon: currentIcon, count, menu: options, current: true }]}
	title={current}
	description={countDescription}
	{actions}
	{pinned}
	{children}
	clear={!!children}
/>
