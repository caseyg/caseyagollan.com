<script lang="ts">
	import { Avatar, AvatarFallback, AvatarImage } from '@ui-sdk/svelte/avatar';

	interface Props {
		src?: string;
		/** Used for alt text and the initial shown while the image loads, or when there is none. */
		name?: string;
		size?: 'xs' | 'sm' | 'md';
		/** A small count on the picture's corner, such as `4×` for someone who liked four posts. */
		badge?: string;
		class?: string;
	}

	let { src, name = '', size = 'md', badge, class: className = '' }: Props = $props();
</script>

{#snippet picture()}
	<Avatar class="avatar avatar--{size} {className}">
		{#if src}<AvatarImage class="avatar-image" {src} alt={name} loading="lazy" />{/if}
		<AvatarFallback class="avatar-fallback" role="img" aria-label={src ? undefined : name || 'Unknown'}>{name.charAt(0) || '?'}</AvatarFallback>
	</Avatar>
{/snippet}

{#if badge}
	<span class="avatar-badged">{@render picture()}<span class="avatar-badge">{badge}</span></span>
{:else}
	{@render picture()}
{/if}

<style>
	:global(.avatar) {
		position: relative;
		display: block;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: var(--radius-full);
		background: var(--surface-3);
	}

	:global(.avatar--md) {
		width: 2.75rem;
		height: 2.75rem;
	}

	:global(.avatar--sm) {
		width: 2rem;
		height: 2rem;
	}

	:global(.avatar--xs) {
		width: 1.5rem;
		height: 1.5rem;
		font-size: var(--fs-xs);
	}

	.avatar-badged {
		position: relative;
		display: inline-block;
		flex-shrink: 0;
	}

	.avatar-badge {
		position: absolute;
		right: -0.35em;
		bottom: -0.25em;
		padding: 0.05em 0.4em;
		border: 2px solid var(--bg-primary);
		border-radius: var(--radius-full);
		background: var(--text-primary);
		color: var(--bg-primary);
		font-size: var(--fs-xs);
		font-weight: var(--fw-semibold);
		line-height: 1.3;
		font-variant-numeric: tabular-nums;
	}

	:global(.avatar-image) {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	:global(.avatar-fallback) {
		display: flex;
		align-items: center;
		justify-content: center;
		width: 100%;
		height: 100%;
		font-size: 1.1em;
		font-weight: var(--fw-semibold);
		text-transform: uppercase;
	}
</style>
