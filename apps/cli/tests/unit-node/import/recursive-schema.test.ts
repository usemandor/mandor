// A document whose model has definitions of its own and holds itself: what the import keeps
// resolves on its own, for the checker of the app, `mandor validate` and the export.

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { documentRootOf } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runMandor } from '../../../src/cli/run-mandor.js';
import type { CliFixture } from '../support/cli-fixture.js';
import { committedFixtures } from '../support/committed-fixture.js';
import { testIo } from '../support/test-io.js';

const SPEC = `openapi: 3.1.0
info: { title: Trees, version: 1.0.0 }
paths:
  /trees:
    post:
      operationId: makeTree
      requestBody:
        content:
          application/json: { schema: { $ref: '#/components/schemas/Node' } }
      responses:
        '200':
          description: ok
          content:
            application/json: { schema: { $ref: '#/components/schemas/Node' } }
components:
  schemas:
    Node:
      type: object
      $defs: { Label: { type: string } }
      properties:
        label: { $ref: '#/components/schemas/Node/$defs/Label' }
        next: { $ref: '#/components/schemas/Node' }
`;

let fixture: CliFixture;

async function run(...argv: string[]): Promise<number> {
    return runMandor(testIo(argv, { appData: fixture.appData }).io);
}

/** Every local reference of a document that leads nowhere in it. */
function dangling(node: unknown, root: unknown): string[] {
    if (typeof node !== 'object' || node === null) {
        return [];
    }

    const found = Object.values(node).flatMap((each) => dangling(each, root));
    const reference: unknown = Reflect.get(node, '$ref');

    if (typeof reference !== 'string' || !reference.startsWith('#/')) {
        return found;
    }

    let target = root;

    for (const step of reference.slice(2).split('/')) {
        target = typeof target === 'object' && target !== null ? Reflect.get(target, step) : null;
    }

    return target === undefined || target === null ? [...found, reference] : found;
}

const committed = committedFixtures('request');

beforeEach(async () => {
    fixture = await committed();
});

afterEach(async () => {
    await fixture.stop();
});

describe('importing a model that holds itself', () => {
    it('keeps a schema that the file of the workspace and its OpenAPI resolve', async () => {
        const spec = join(dirname(fixture.root), 'trees.yaml');
        const mandor = join(dirname(fixture.root), 'trees.mandor.yaml');
        const openapi = join(dirname(fixture.root), 'trees.json');

        await writeFile(spec, SPEC);

        expect(await run('import', spec, '--new-workspace')).toBe(0);
        expect(await run('export', 'Trees', '--format', 'mandor', '--out', mandor)).toBe(0);
        expect(await run('validate', mandor, '--strict')).toBe(0);
        expect(await run('export', 'Trees', '--format', 'openapi', '--out', openapi)).toBe(0);

        const written = documentRootOf(await readFile(openapi, 'utf8'));

        // The model is there with what it holds, not as an empty one of its name.
        expect(written).toMatchObject({
            components: {
                schemas: {
                    Node: { properties: { next: { $ref: '#/components/schemas/Node' } } },
                },
            },
        });
        expect(dangling(written, written)).toEqual([]);
    });
});
