import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LINT_HEAP_BYTES, LINT_NODE_FLAGS } from '../../workspace/lint-heap.mjs';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const WORKFLOWS = '.github/workflows';

function read(path) {
    return readFile(join(ROOT, path), 'utf8');
}

describe('the heap of the lint', () => {
    it('is four gigabytes, said in the megabytes V8 reads', () => {
        expect(LINT_HEAP_BYTES).toBe(4 * 1024 ** 3);
        expect(LINT_NODE_FLAGS).toEqual(['--max-old-space-size=4096']);
    });

    it.each(['tools/lint.mjs', 'tools/check.mjs'])('goes to the ESLint %s starts', async (path) => {
        expect(await read(path)).toMatch(/\[\.\.\.LINT_NODE_FLAGS, (?:BIN\.eslint|ESLINT), /u);
    });

    /**
     * V8 puts the flag above the `resourceLimits` of every worker of the process, so with it in the
     * environment a test of a ceiling of 32 MB fills gigabytes and passes for the wrong reason.
     */
    it('is given to no other Node of a run', async () => {
        const workflows = await readdir(join(ROOT, WORKFLOWS));
        const paths = [
            'compose.ci.yaml',
            'tools/ci/Dockerfile',
            ...workflows.map((name) => `${WORKFLOWS}/${name}`),
        ];
        const texts = await Promise.all(paths.map(read));

        expect(texts.filter((text) => text.includes('max-old-space-size'))).toEqual([]);
    });
});
