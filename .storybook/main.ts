import type { StorybookConfig } from '@storybook/sveltekit';

// Stories use sample pages, so a build without network access needn't fetch cag.wiki.
process.env.WIKI_OPTIONAL ??= '1';

const config: StorybookConfig = {
	stories: ['../src/lib/components/**/*.stories.@(ts|svelte)'],
	addons: ['@storybook/addon-docs', '@storybook/addon-svelte-csf'],
	framework: '@storybook/sveltekit',
	// Serve the site's images and generated Pagefind index from their normal paths.
	staticDirs: ['../static', { from: './public', to: '/' }],
	core: { disableTelemetry: true },
	async viteFinal(config) {
		// Relative asset URLs work both at localhost:6006 and /storybook/ in production.
		// The stylesheet names the site's own fonts and marks from the root (/fonts/, /logos/), where
		// the site serves them. The built Storybook sits under /storybook/, so its stylesheets, in
		// assets/, reach them one folder up instead.
		const rootFiles = {
			name: 'storybook-root-files',
			apply: 'build' as const,
			generateBundle(_: unknown, bundle: Record<string, { type: string; fileName: string; source?: string | Uint8Array }>) {
				for (const file of Object.values(bundle)) {
					if (file.type === 'asset' && file.fileName.endsWith('.css') && typeof file.source === 'string') file.source = file.source.replace(/url\((['"]?)\/(fonts|logos)\//g, 'url($1../$2/');
				}
			}
		};
		return { ...config, base: './', plugins: [...(config.plugins ?? []), rootFiles] };
	}
};
export default config;
