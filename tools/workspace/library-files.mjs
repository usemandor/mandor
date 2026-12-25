import { createRequire } from 'node:module';

const { resolve } = createRequire(import.meta.url);

/**
 * The libraries a bundle for node takes from the file node itself loads. A bundler prefers the
 * `module` file of a manifest, and that of `ohm-js` hands over a `default` and nothing else: the
 * Bruno library requires it, finds no `grammar` and throws, in the built program and never in a
 * test, which loads the file node does.
 */
export const libraryFiles = { 'ohm-js': resolve('ohm-js') };
