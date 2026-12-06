import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { wiki } from './utils/vite-wiki';
import { parseAboutFile } from './src/lib/home-about-file';

/** The homepage sections and h-card as last committed to the content repository, when the submodule has them. */
function homeAbout() {
	try {
		return parseAboutFile(readFileSync(new URL('./content/pages/home/about.md', import.meta.url), 'utf8'));
	} catch {
		return null;
	}
}

export default defineConfig({
	plugins: [wiki(), sveltekit()],
	// Canonical discovery; preview builds can override both endpoint values.
	define: { __HOME_ABOUT__: JSON.stringify(homeAbout()), __MICROPUB_ENDPOINT__: JSON.stringify(process.env.PUBLIC_MICROPUB_ENDPOINT || 'https://caseyagollan.com/micropub'), __INDIEAUTH_ISSUER__: JSON.stringify(process.env.PUBLIC_INDIEAUTH_ISSUER || 'https://caseyagollan.com/') },
	build: {
		chunkSizeWarningLimit: 1000, // Increase limit for Three.js (3D library visualization)
		// Skip gzipping every chunk just to print its size in the build log.
		reportCompressedSize: false
	}
});
