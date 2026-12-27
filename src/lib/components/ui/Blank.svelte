<script lang="ts">
	interface Props {
		/** What there is none of, for screen readers. */
		label: string;
	}

	let { label }: Props = $props();
</script>

<!--
	The place of something there is none of: a quiet box that keeps a section standing where it
	would otherwise drop out, so what is around it stays put. It says nothing to the eye.
-->
<div class="blank" role="img" aria-label={label}></div>

<style>
	.blank {
		min-block-size: 6rem;
		border: 1px dashed var(--border-strong);
		border-radius: var(--radius-sm, 4px);
	}
</style>
