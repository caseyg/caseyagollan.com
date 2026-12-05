<script lang="ts">
	import { link, picture } from '$lib/outline-edit';
	import { Notice, SegmentedPill, Spinner, Switch } from '$lib/components/ui';
	import OutlineField from '$lib/components/ui/OutlineField.svelte';
	import TelescopicText from '$lib/components/ui/TelescopicText.svelte';

	interface Props {
		/** The text, as a Markdown bulleted list. */
		value?: string;
		/** Keeps a picture and answers its address. Without it, pictures can't be dropped in. */
		upload?: (file: File) => Promise<string>;
	}

	let { value = $bindable(''), upload }: Props = $props();

	let field = $state<ReturnType<typeof OutlineField>>();
	let chooser = $state<HTMLInputElement>();
	let view = $state('write');
	let unfolded = $state(false);
	let uploading = $state(0);
	let failure = $state('');

	/** Links the selected words, leaving the address to be typed. */
	export function addLink() {
		view = 'write';
		field?.edit((state) => link(state));
	}

	/** Opens the device's file chooser for pictures, which go in at the cursor. */
	export function choosePicture() {
		view = 'write';
		chooser?.click();
	}

	/** Puts a picture already kept into the text at the cursor. */
	export function addPicture(src: string, alt = '') {
		view = 'write';
		field?.edit((state) => picture(state, src, alt));
	}

	const named = (name: string) => name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');

	async function addPictures(files: File[]) {
		if (!upload) return;
		failure = '';
		for (const file of files) {
			if (!file.type.startsWith('image/')) { failure = `${file.name} isn’t a picture.`; continue; }
			uploading++;
			try {
				const src = await upload(file);
				field?.edit((state) => picture(state, src, named(file.name)));
			} catch (cause) {
				failure = `${file.name}: ${cause instanceof Error ? cause.message : 'The upload failed.'}`;
			} finally { uploading--; }
		}
	}
</script>

<!--
	The homepage's telescopic text being written: the outline on one side, the text as visitors get
	it on the other (one at a time on a narrow screen). Either side can be written in and the
	other follows; the outline is where lines are added, nested and moved. Pictures are dropped or pasted into the
	outline, or chosen through `choosePicture`; `addLink` links the selected words. The page puts
	the buttons for both in its bar.
-->
<div class="telescope-editor" data-view={view}>
<div class="panes">
	<div class="views">
		<SegmentedPill label="View" tone="quiet" size="md" bind:value={view} segments={[{ label: 'Write', value: 'write' }, { label: 'Preview', value: 'preview' }]} />
	</div>
	<div class="write">
		{#if failure}<Notice tone="error">{failure}</Notice>{/if}
		<div class="field">
			<OutlineField bind:this={field} bind:value label="Homepage text" onfiles={upload ? addPictures : undefined} />
			{#if uploading}<span class="busy"><Spinner label="Uploading picture" size={16} /></span>{/if}
		</div>
		<input bind:this={chooser} class="visually-hidden" type="file" accept="image/*" multiple tabindex="-1" aria-hidden="true" onchange={(event) => { void addPictures(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''; }} />
	</div>
	<div class="preview">
		<div class="options"><Switch bind:checked={unfolded}>Unfold all</Switch></div>
		{#key unfolded}<TelescopicText source={value} {unfolded} editable onchange={(next) => (value = next)} />{/key}
	</div>
</div>
</div>

<style>
	.telescope-editor {
		container-type: inline-size;
	}

	.panes {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
	}

	.write,
	.preview {
		min-width: 0;
	}

	.write :global(.notice) {
		margin-top: 0;
	}

	.field {
		position: relative;
	}

	.busy {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
	}

	/* The homepage's own weight, at a size that fits beside the outline. */
	.preview {
		font-size: var(--fs-xl);
		font-weight: 100;
		line-height: 1.5;
	}

	.options {
		display: flex;
		justify-content: flex-end;
		margin-bottom: var(--space-3);
		font-size: var(--fs-sm);
		font-weight: var(--fw-regular);
	}

	[data-view='write'] .preview,
	[data-view='preview'] .write {
		display: none;
	}

	/* Room for both: side by side, the preview staying in sight while the outline scrolls. */
	@container (min-width: 52rem) {
		.panes {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			gap: var(--space-6);
		}

		.panes > .views {
			display: none;
		}

		.panes > .write,
		.panes > .preview {
			display: block;
		}

		.panes > .preview {
			position: sticky;
			top: calc(var(--space-7) + var(--space-4));
			align-self: start;
			max-height: calc(100dvh - var(--space-7) - var(--space-6));
			overflow-y: auto;
		}
	}
</style>
