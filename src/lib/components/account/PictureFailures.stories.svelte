<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { PictureFailures as Failures } from '$lib/source-status';
	import PictureFailures from './PictureFailures.svelte';

	const failures: Failures = {
		total: 13_637, sought: 0, back: 0, moved: 0,
		why: [['Answered 404', 6_580], ['Answered 500', 1_990], ['Answered 403', 1_660], ['A web page, not a picture', 650], ['Public DNS lookup failed', 480], ['Public fetch failed', 430], ['Answered 400', 260], ['Answered 526', 250], ['Public DNS has no addresses', 220], ['Answered 520', 180]],
		sources: [['raindrop', 11_240], ['readwise', 2_180], ['arena', 217]],
		years: [['2026', 310], ['2025', 420], ['2024', 380], ['2022', 610], ['2018', 2_240], ['2017', 2_610], ['2015', 1_930], ['2014', 2_480], ['2012', 1_420], ['undated', 1_237]],
		hosts: [['pbs.twimg.com', 2_140, 'Answered 404'], ['images.example-cdn.net', 1_610, 'Answered 500'], ['static01.nyt.com', 880, 'Answered 403'], ['media.tumblr.com', 640, 'Answered 404'], ['cdn-images-1.medium.com', 410, 'Answered 404'], ['a-very-long-subdomain-name.cloudfront.example.org', 120, 'Public DNS lookup failed']]
	};

	const { Story } = defineMeta({ title: 'Site/PictureFailures', component: PictureFailures });
</script>

<!-- On /account under Words in pictures, closed: one line with the count. -->
<Story name="Closed" args={{ failures }} />

<!-- Opened: why, which source, which year, and the hosts with the most. -->
<Story name="Open" args={{ failures, open: true }} />

<!-- After the second look: how many came back, and how. -->
<Story name="Looked for again" args={{ failures: { ...failures, total: 9_410, sought: 9_410, back: 1_180, moved: 3_047 }, open: true }} />

<!-- Nothing failed: nothing is shown. -->
<Story name="None" args={{ failures: { total: 0, sought: 0, back: 0, moved: 0, why: [], sources: [], years: [], hosts: [] } }} />
