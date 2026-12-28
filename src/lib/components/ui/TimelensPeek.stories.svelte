<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TimelensPeek from './TimelensPeek.svelte';

	const { Story } = defineMeta({ title: 'Primitives/TimelensPeek', component: TimelensPeek });
</script>

<!-- Point along the strip for that moment's frame. -->
<Story name="Default" asChild>
	<div style="padding-top: 10rem">
		<div style="height: 4rem">
			<TimelensPeek id="dfa2dd6bf3c2c7ff"><img src="/timelens/dfa2dd6bf3c2c7ff.jpg" alt="" style="display: block; width: 100%; height: 100%" /></TimelensPeek>
		</div>
	</div>
</Story>
