import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { holdsNoSecretValue, marksNoSecret } from '../../src/repo/fit-for-history.js';

const ENVIRONMENT = 'workspaces/payments/environments/dev.yaml';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-fit-for-history-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

async function write(path: string, text: string): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
}

function variables(value: string, secret: boolean): string {
    return `id: dev\nname: Dev\nvariables:\n  - name: TOKEN\n    value: '${value}'\n    enabled: true\n    secret: ${String(secret)}\n`;
}

describe('whether a file can go to the history as it is', () => {
    it.each([
        [
            'an environment with a secret that holds no value',
            ENVIRONMENT,
            variables('', true),
            true,
        ],
        [
            'an environment with a value typed into a secret',
            ENVIRONMENT,
            variables('abc', true),
            false,
        ],
        ['an environment with a plain value', ENVIRONMENT, variables('abc', false), true],
        [
            'the globals with a value typed into a secret',
            'globals.yaml',
            variables('abc', true),
            false,
        ],
        [
            'an environment that does not read and marks a secret',
            ENVIRONMENT,
            'secret: true\n  - [',
            false,
        ],
        ['an environment that does not read and marks none', ENVIRONMENT, 'name: [', true],
        ['a doc that says secret', 'workspaces/payments/docs/a.md', 'secret: true', true],
        [
            'a copy of an environment with a value typed into a secret',
            'workspaces/payments/environments/dev copy.yaml',
            variables('abc', true),
            false,
        ],
        [
            'an environment whose variables merge a secret and its value in',
            ENVIRONMENT,
            'base: &base {secret: true, value: abc}\nid: dev\nname: Dev\nvariables:\n  - { <<: *base, name: TOKEN, enabled: true }\n',
            false,
        ],
    ])('answers for %s', async (_case, path, text, fit) => {
        await write(path, text);

        await expect(holdsNoSecretValue(root, path)).resolves.toBe(fit);
    });

    it('lets the removal of a file go', async () => {
        await expect(holdsNoSecretValue(root, ENVIRONMENT)).resolves.toBe(true);
        await expect(marksNoSecret(root, ENVIRONMENT)).resolves.toBe(true);
    });

    it('keeps back what the disk does not give', async () => {
        await mkdir(join(root, ENVIRONMENT), { recursive: true });

        await expect(holdsNoSecretValue(root, ENVIRONMENT)).resolves.toBe(false);
    });
});
