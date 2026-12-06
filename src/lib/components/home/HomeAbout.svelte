<script lang="ts">
	interface Props {
		/** `both` sets Currently beside Exploring; `currently` is the first paragraph alone. */
		show?: 'both' | 'currently';
	}

	let { show = 'both' }: Props = $props();
</script>

<div class="about" class:both={show === 'both'}>
	<section id="currently">
		<h2>Currently</h2>
		<p>
			I'm a Senior Manager of Engineering in IBM's Product Excellence Office, leading a team that builds AI productivity
			platforms for hundreds of product teams across one of the largest and oldest technology companies.{#if show === 'both'}
				{' '}Our focus: helping PMs and designers spend less time on synthesis work and more time on strategy. Recently shipped:
				agents for product teams, a dashboard tracking 70+ product strategy metrics, and a research library connecting 1,000+
				UX insights to roadmaps.{/if}
		</p>
		{#if show === 'both'}
			<p>
				I serve on the board of the global ResearchOps Community (18,000+ practitioners) and am a member of ChaCha Club.
				Before IBM, I co-founded the School for Poetic Computation and led operations at NYU's AI Now Institute.
			</p>
			<p>Outside work: knowledge gardening in Obsidian, writing personal software, reading about alternative organizing and technology critique.</p>
		{/if}
	</section>
	{#if show === 'both'}
		<section id="exploring">
			<h2>Exploring</h2>
			<ul>
				<li><strong>Enterprise-scale AI design and deployment</strong> — Shipping agents, dashboards, and integrations within IBM. Building a deeper understanding of the unique affordances, possibilities, and limitations of applied AI with each release.</li>
				<li><strong>Open platforms</strong> — Writing and speaking about the need for interoperable systems in enterprise product development. Keeping an eye on platforms that prioritize data ownership, integration, and extensibility over vendor lock-in.</li>
				<li><strong>Local-first, decentralized, and indieweb software</strong> — Using Obsidian for local-first knowledge mangement and IndieKit for social publishing and catchement. Prototyping Otso, a set of tools for greater data ownership and agency. Always interested in trying opinionated new software.</li>
				<li><strong>Operations as design</strong> — Advocating for the (often) invisible "work behind the work": building the systems, culture, and practices that set teams up for success at scale. Researching organizational design and politics across large and old institutions.</li>
			</ul>
		</section>
	{/if}
</div>

<style>
	.about {
		font-size: var(--fs-md);
		font-weight: var(--fw-light);
		line-height: 1.6;
		text-wrap: pretty;
	}

	.about.both {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
		gap: var(--spacing-lg);
	}

	h2 {
		margin: 0 0 var(--space-4);
		font-size: var(--fs-2xl);
		font-weight: var(--fw-regular);
		line-height: 1.3;
		letter-spacing: var(--tracking-tight);
	}

	p {
		margin: 0 0 var(--space-4);
	}

	p:last-child {
		margin-bottom: 0;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		margin-bottom: var(--space-2);
	}

	strong {
		font-variant: small-caps;
		font-weight: var(--fw-semibold);
		letter-spacing: 0.02em;
		text-transform: lowercase;
	}
</style>
