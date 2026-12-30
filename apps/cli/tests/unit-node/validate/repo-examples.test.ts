import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { repoExamples } from '../../../src/validate/repo-examples.js';

const BODY = `bodySchema: '{"$ref":"Id"}'\nbody: { type: json, content: '"one"' }\n`;

let root: string;

async function put(path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
}

async function workspace(id: string, name: string): Promise<void> {
    const home = `workspaces/${id}`;

    await put(`${home}/workspace.yaml`, `id: ${id}\nname: ${name}\nkind: sync\n`);
    await put(`${home}/models/Id.model.yaml`, `schema: '{"type":"integer"}'\n`);
    await put(`${home}/collections/c/collection.yaml`, 'name: C\n');
    await put(
        `${home}/collections/c/add.yaml`,
        `kind: request\nname: add\nmethod: POST\nurl: http://x.test/add\n${BODY}`,
    );
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-examples-'));
    await put('mandor.yaml', 'formatVersion: 1\nname: Local\nworkspaces: [w1, w2]\n');
    await workspace('w1', 'Shop');
    await workspace('w2', 'Bank');
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 10 });
});

describe('the examples of a whole repo', () => {
    it('are judged a workspace at a time, each item behind the name of its own', async () => {
        const { brokenExamples, missingResponses } = await repoExamples(root);

        expect(missingResponses).toEqual([]);
        expect(brokenExamples.map(({ item, at }) => [item, at])).toEqual([
            ['Shop/C/POST add', '/body'],
            ['Bank/C/POST add', '/body'],
        ]);
    });
});
