// `claim-followed.ts`: a rename rewrites the calls of every file, and one that held exactly what an
// import wrote claims what it holds after, whatever it is.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { connectionClaimFingerprint, modelFingerprint } from '@mandor/interop-core';
import {
    parseCollectionItem,
    parseConnection,
    parseFolderSettings,
    parseModelFile,
} from '@mandor/schema';
import { parse } from 'yaml';

import { itemFingerprint } from '../../src/import/existing-nodes.js';
import { ownFingerprint, ownFolderFingerprint } from '../../src/import/own-collection.js';
import { renameModel } from '../../src/named-model/rename-model.js';
import { modelsWorkspace } from './models-workspace.js';

/** A schema as each file writes it, between the quotes yaml keeps a text in. */
const CALL = `'{"$ref":"Order"}'`;

const ITEM = `kind: request
name: Create
method: POST
url: https://api.example.com
bodySchema: ${CALL}
`;

const HEADERS = `headers:
  - key: X-Order
    value: ''
    enabled: true
    schema: ${CALL}
`;

const RESPONSES = `responses:
  - name: Unauthorized
    status: '401'
    contentType: application/json
    body: ''
    schema: ${CALL}
`;

type Claimed = { claimed: string | undefined; held: string };

type Kind = {
    path: string;
    text: string;
    key: string;
    of: (input: unknown) => Claimed;
};

const KINDS: readonly Kind[] = [
    {
        path: 'collections/shop/create.yaml',
        text: ITEM,
        key: 'origin',
        of: (input) => {
            const item = parseCollectionItem(input);

            return { claimed: item.origin?.fingerprint, held: itemFingerprint(item) };
        },
    },
    {
        path: 'collections/shop/collection.yaml',
        text: `name: Shop\n${HEADERS}`,
        key: 'importOrigin',
        of: (input) => {
            const settings = parseFolderSettings(input);

            return {
                claimed: settings.importOrigin?.fingerprint,
                held: ownFingerprint(settings),
            };
        },
    },
    {
        path: 'collections/shop/orders/folder.yaml',
        text: `name: Orders\n${HEADERS}${RESPONSES}`,
        key: 'importOrigin',
        of: (input) => {
            const settings = parseFolderSettings(input);

            return {
                claimed: settings.importOrigin?.fingerprint,
                held: ownFolderFingerprint(settings),
            };
        },
    },
    {
        path: 'connections/chat.yaml',
        text: `id: chat\nname: Chat\nurl: wss://api.example.com\nenvironmentId: null\n${HEADERS}`,
        key: 'origin',
        of: (input) => {
            const connection = parseConnection(input);
            const held = connectionClaimFingerprint(connection.name, connection);

            return { claimed: connection.origin?.fingerprint, held };
        },
    },
    {
        path: 'models/Cart.model.yaml',
        text: `schema: ${CALL}\n`,
        key: 'origin',
        of: (input) => {
            const model = parseModelFile(input);

            return { claimed: model.origin?.fingerprint, held: modelFingerprint(model) };
        },
    },
];

function claim({ key }: Kind, fingerprint: string): string {
    return `${key}:\n  kind: openapi\n  sourceId: shop\n  fingerprint: ${fingerprint}\n`;
}

/** The file as an import leaves it: claiming exactly what it holds. */
function imported(kind: Kind): string {
    const { held } = kind.of(parse(`${kind.text}${claim(kind, 'none')}`));

    return `${kind.text}${claim(kind, held)}`;
}

let workspace: Awaited<ReturnType<typeof modelsWorkspace>>;

async function renamed(files: Record<string, string>): Promise<void> {
    workspace = await modelsWorkspace({ 'models/Order.model.yaml': "schema: '{}'\n", ...files });

    await renameModel(workspace.root, 'w1', 'Order', 'Purchase');
}

afterEach(async () => {
    await workspace.dispose();
});

describe.each(KINDS)('renaming a model that $path calls', (kind) => {
    it('claims what the file holds now when it was as imported', async () => {
        await renamed({ [kind.path]: imported(kind) });

        const text = await workspace.read(kind.path);
        const after = kind.of(parse(text));

        expect(text).toContain('Purchase');
        expect(after.claimed).toBe(after.held);
    });

    it('leaves the claim of one a person edited', async () => {
        await renamed({ [kind.path]: `${kind.text}${claim(kind, 'before')}` });

        expect(kind.of(parse(await workspace.read(kind.path))).claimed).toBe('before');
    });
});

describe('renaming a model that an unreadable file calls', () => {
    beforeEach(async () => {
        await renamed({ 'collections/shop/odd.yaml': `kind: unheard\nschema: ${CALL}\n` });
    });

    it('rewrites the call all the same', async () => {
        await expect(workspace.read('collections/shop/odd.yaml')).resolves.toContain('Purchase');
    });
});
