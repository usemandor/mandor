import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const { resolve } = createRequire(import.meta.url);

/**
 * The libraries whose file for the programs that run on node is chosen here, because the one a
 * bundler or node picks by the manifest is wrong. The tests read the same ones.
 *
 * - `ohm-js`: a bundler prefers the `module` file, which hands over a `default` and nothing else.
 *   The Bruno library requires it, finds no `grammar` and throws, in the built program and never in
 *   a test. It takes the file node loads.
 * - `yaml`: the build for node asks the environment for a debug switch at every word it reads,
 *   which on Windows is a call to the system and a third of the time a document takes. It takes the
 *   build for browsers, the same parser without that question.
 * - `punycode`: node's own module of that name is deprecated, and a bundled library that requires it
 *   makes the built program print DEP0040, as the AsyncAPI parser does through `node-fetch`. It
 *   takes the package of that name, which is what the warning asks for.
 */
export const libraryFiles = [
    { find: /^ohm-js$/u, replacement: resolve('ohm-js') },
    { find: /^punycode$/u, replacement: resolve('punycode/punycode.js') },
    {
        find: /^yaml$/u,
        replacement: join(dirname(resolve('yaml/package.json')), 'browser/index.js'),
    },
];
