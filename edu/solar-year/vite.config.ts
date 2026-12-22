import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const rawBase = process.env.BASE_PATH ?? '';
if (rawBase !== '' && (!rawBase.startsWith('/') || rawBase.endsWith('/'))) {
	throw new Error(`BASE_PATH must be empty or start with "/" and not end with "/", got "${rawBase}"`);
}
const basePath = rawBase as '' | `/${string}`;

// SvelteKit 3 reads its config from this plugin call, not from svelte.config.js.
export default defineConfig({
	plugins: [
		sveltekit({
			adapter: adapter({ pages: 'build', assets: 'build', strict: true }),
			paths: { base: basePath },
			prerender: { entries: ['/', '/calendar', '/light-time', '/world-lab', '/fieldwork'] },
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					'style-src': ['self', 'unsafe-inline'],
					'img-src': ['self', 'data:'],
					'font-src': ['self'],
					'connect-src': ['self'],
					'worker-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['self']
				}
			}
		})
	]
});
