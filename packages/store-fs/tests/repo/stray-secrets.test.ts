import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readAnyText } from '../../src/repo/read-any-text.js';
import { strayHoldsNoSecretValue, strayName } from '../../src/repo/stray-secrets.js';
import { inGroups } from '../../src/disk/in-groups.js';

const COPY = 'workspaces/pagos/environments/prod copy.yaml';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-stray-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

async function write(path: string, text: string | Uint8Array): Promise<void> {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
}

function environment(value: string, secret: string): string {
    return `id: prod\nname: Prod\nvariables:\n  - name: TOKEN\n    value: ${value}\n    enabled: true\n    secret: ${secret}\n`;
}

const HELD = environment('tok_1', 'true');
const VARIABLE = '{"name":"TOKEN","value":"tok_1","secret":true}';
const NESTED = `environments:\n  - id: qa\n    name: QA\n    variables:\n      - ${VARIABLE}\n`;
/** A copy a clash was left in: it reads as nothing. */
const CLASHED = `<<<<<<< ours\n${HELD}=======\n>>>>>>> theirs\n`;

describe('whether a file that is no environment may be committed', () => {
    it.each([
        ['workspaces/pagos/environments/Prod.yaml', HELD],
        ['workspaces/pagos/environments/prod.yml', HELD],
        ['workspaces/pagos/environments/prod.yaml~', HELD],
        [COPY, HELD],
        ['workspaces/pagos/environments/viejos/prod.yaml', HELD],
        ['globals.yaml.bak', HELD],
        ['globals copy.yaml', HELD],
        ['notes/anything.txt', HELD],
        ['copy.json', '{"variables":[{"name":"TOKEN","value":"tok_1","secret":true}]}'],
        ['copy.yaml', environment('1234', 'yes')],
        ['copy.yaml', `name: a\n---\n${HELD}`],
        ['copy.yaml', 'variables:\n  TOKEN:\n    value: tok_1\n    secret: true\n'],
        ['workspaces/pagos/environments/broken.bak', 'secret: true\nvalue: tok_1\nname: ['],
        ['globals.old', 'secret: true\nname: ['],
        ['globals.alias', 'secret: *nobody\n'],
        ['workspaces/a/qa.yaml', NESTED],
        ['list.json', `[{"name":"qa","variables":[${VARIABLE}]}]`],
        ['cycle.yaml', `a: &a\n  self: *a\n  variables:\n    - ${VARIABLE}\n`],
        ['workspaces/a/qa-rota.yaml', CLASHED],
        ['qa.yml', CLASHED],
        ['qa.yaml~', CLASHED],
        ['qa.YAML.bak', CLASHED],
        ['bodies/half.json', '{"secret": true, ['],
        ['copy.jsonc', `// qa\n{"variables":[${VARIABLE}]}`],
        ['copy.json', `// qa\n{"variables":[${VARIABLE}]}`],
        ['copy.json.bak', `{"id":"qa", // qa\n"variables":[${VARIABLE}]}`],
        ['workspaces/a/environments/copy.txt', `// qa\n{"variables":[${VARIABLE}]}`],
        ['copy.json5', '{variables: [{secret: true, value: 0x1F /* qa */}]'],
        ['merged.yaml', 'b: &b {secret: true, value: tok_1}\nvariables:\n  k: { <<: *b }\n'],
        [
            'merged-two.yaml',
            'a: &a {secret: true}\nb: &b {value: tok_1}\nvariables:\n  - { <<: [*a, *b] }\n',
        ],
    ])('keeps %s out when it holds the value of a secret', async (path, text) => {
        await write(path, text);

        await expect(strayHoldsNoSecretValue(root, path)).resolves.toBe(false);
    });

    it.each(['utf16le', 'utf16be'] as const)(
        'reads a copy a tool wrote in %s',
        async (encoding) => {
            const bytes = Buffer.from(`\uFEFF${HELD}`, 'utf16le');

            await write(COPY, encoding === 'utf16be' ? bytes.swap16() : bytes);

            await expect(strayHoldsNoSecretValue(root, COPY)).resolves.toBe(false);
        },
    );

    it.each([
        ['a copy already without its value', COPY, environment("''", 'true')],
        ['a copy with a null value', COPY, environment('', 'true')],
        ['a copy of plain values', COPY, environment('tok_1', 'false')],
        ['a body with a key called secret', 'bodies/login.json', '{"secret":"abc","a":1}'],
        [
            'graphql variables with a secret among them',
            'bodies/q.json',
            '{"variables":{"input":{"secret":"abc","value":"z"}}}',
        ],
        [
            'an openapi document',
            'api.yaml',
            'openapi: 3.1.0\ncomponents:\n  securitySchemes:\n    secret: {type: apiKey}\n',
        ],
        ['a file of no data format that does not read', 'bodies/half.txt', '{"secret": true, ['],
        ['a doc that shows one in a block of code', 'a.md', `# Doc\n\n\`\`\`yaml\n${HELD}\`\`\`\n`],
        ['a script that says it', 'a.js', 'export const a = { secret: true };\n'],
        [
            'a request whose body is a text with those words',
            'workspaces/a/collections/login.yaml',
            'name: Login\nbody:\n  content: |\n    variables:\n      - value: tok_1\n        secret: true\n',
        ],
        ['a cycle with no variables', 'cycle.yaml', 'a: &a\n  self: *a\nsecret: true\n'],
        [
            'a merged variable that says no over what it merges',
            'merged.yaml',
            'b: &b {secret: true, value: tok_1}\nvariables:\n  k: { <<: *b, secret: false }\n',
        ],
        ['a list', 'list.yaml', '- secret: true\n  value: a\n'],
        ['variables that are no objects', 'list.yaml', 'variables: [secret, 1]\nsecret: true\n'],
        ['a stream with a plain document', 'list.yaml', 'secret: true\n---\nplain\n'],
        ['a broken file with no mark', COPY, 'name: ['],
    ])('lets %s go', async (_case, path, text) => {
        await write(path, text);

        await expect(strayHoldsNoSecretValue(root, path)).resolves.toBe(true);
    });

    it('lets go what is not there, or is a folder', async () => {
        await write('a/b.yaml', HELD);

        await expect(strayHoldsNoSecretValue(root, 'gone.yaml')).resolves.toBe(true);
        await expect(strayHoldsNoSecretValue(root, 'a')).resolves.toBe(true);
    });

    it('keeps out what the disk does not give', async () => {
        await expect(strayHoldsNoSecretValue(root, 'a\0b')).resolves.toBe(false);
    });
});

describe('the name a file that was held back carries', () => {
    it.each([
        ['name: Prod\n', 'Prod'],
        ['name: 3\n', ''],
        ['name: [', ''],
        ['', ''],
    ])('is read from %j', async (text, name) => {
        await write(COPY, text);

        await expect(strayName(root, COPY)).resolves.toBe(name);
    });

    it('is none for a file that is gone or cannot be read', async () => {
        await mkdir(join(root, 'folder'));

        await expect(strayName(root, 'gone.yaml')).resolves.toBe('');
        await expect(strayName(root, 'folder')).resolves.toBe('');
        await expect(readAnyText(join(root, 'folder'))).rejects.toThrow();
    });
});

describe('work done in groups', () => {
    it('answers in the order of the items', async () => {
        const items = Array.from({ length: 20 }, (_, index) => index);

        await expect(inGroups(items, (item) => Promise.resolve(item * 2))).resolves.toEqual(
            items.map((item) => item * 2),
        );
    });
});
