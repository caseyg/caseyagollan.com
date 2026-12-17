<script lang="ts">
	import MoreMenu from '../ui/MoreMenu.svelte';
	import type { ContextMenuItem } from '../ui/ContextMenu.svelte';
	import { COMPOSER_KINDS, isComposerKind, type ComposerKind } from '$lib/composer-kinds';
	import { kindIcon, type IndexItem } from '$lib/post-index';

	interface Props {
		/** A composer draft's line (one with `draftId`). */
		item: IndexItem;
		/** Asked to delete the draft. */
		ondelete: (item: IndexItem) => unknown;
		/** Asked to make the draft another type. */
		onmove: (item: IndexItem, kind: ComposerKind) => unknown;
	}

	let { item, ondelete, onmove }: Props = $props();

	const items = $derived<ContextMenuItem[]>([
		{
			value: 'type', label: 'Change type', icon: kindIcon(item.kind),
			items: (Object.keys(COMPOSER_KINDS) as ComposerKind[]).map((kind) => ({ value: `type:${kind}`, label: COMPOSER_KINDS[kind].label, icon: kindIcon(kind), group: COMPOSER_KINDS[kind].group, radio: true, checked: kind === item.kind }))
		},
		{ value: 'delete', label: 'Delete', icon: 'trash', destructive: true, group: 'delete' }
	]);

	function act(value: string) {
		if (value === 'delete') return ondelete(item);
		const kind = value.startsWith('type:') ? value.slice(5) : '';
		if (isComposerKind(kind) && kind !== item.kind) return onmove(item, kind);
	}
</script>

<!-- A saved draft's ⋯ in a drafts list: change its type without opening it, or delete it. -->
<MoreMenu label="Actions for {item.title}" size="sm" align="end" {items} onAction={act} />
