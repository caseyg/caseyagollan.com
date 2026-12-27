<script lang="ts">
	import Icon from '../ui/Icon.svelte';
	import Popover from '../ui/Popover.svelte';
	import DraftHillLive from '../posts/DraftHillLive.svelte';
	import TagPagesSwitch from './TagPagesSwitch.svelte';

	interface Props {
		/** The draft open in the editor, as its hill chart key. */
		currentKey?: string;
		/** List the drafts again, as just after saving one. */
		fresh?: boolean;
		/** Sample drafts kept on the page, for Storybook. */
		demo?: boolean;
		/** The draft was put on its tags' outlines or taken off them. */
		onoutline?: () => void;
	}
	let { currentKey, fresh = false, demo = false, onoutline }: Props = $props();
</script>

<!-- The drafts hill chart, behind an icon in the composer's bar: the same chart and controls as the posts page. -->
<Popover panelClass="hill-panel" align="end" label="Hill chart">
	{#snippet trigger()}<Icon name="hill" size={20} />{/snippet}
	<DraftHillLive audience="owner" compact listOpen {currentKey} {fresh} {demo} />
	{#if currentKey}<TagPagesSwitch {currentKey} {demo} onchange={onoutline} />{/if}
</Popover>

<style>
	:global(.hill-panel) {
		box-sizing: border-box;
		width: min(26rem, calc(100vw - 2 * var(--space-4)));
		padding: var(--space-3);
	}
</style>
