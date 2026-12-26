import { rememberSessionSecrets } from '@mandor/runner';
import { createEnvironment } from '@mandor/schema';
import {
    createCollection,
    createCollectionItem,
    createConnection,
    createDoc,
    writeDoc,
    writeEnvironment,
    writeItem,
} from '@mandor/store-fs';

import { exportFiles, type ExportAsk } from '../../../src/export/export-files.js';
import { addressTargets } from '../../../src/address/address-targets.js';
import { nameAddress } from '../../../src/address/address.js';
import { oneTarget, type OneTarget } from '../../../src/address/one-target.js';
import { repoWorkspaces } from '../../../src/repos/repo-workspaces.js';
import { type CliFixture, WORKSPACE } from './cli-fixture.js';
import { captured } from './test-io.js';

/** A value of the environment that nobody may read: what a pipeline keeps in its own secrets. */
export const SECRET = 'tok_9f4c2ae7';

/**
 * Orders of Request: a request at the top and a folder "Public" with two, one tagged `partner`
 * and one `internal`. The header of each carries the secret variable, and the description of
 * one spells the value that the session knows is secret.
 */
export async function seedExportable(fixture: CliFixture): Promise<void> {
    await fixture.file('orders/collection.yaml', 'name: Orders\n');
    await fixture.file('orders/public/folder.yaml', 'name: Public\n');
    await fixture.request('orders/create', {
        name: 'Create',
        method: 'POST',
        url: '{{baseUrl}}/orders',
        scripts: { onResponse: { source: SCRIPT } },
    });
    await fixture.request(
        'orders/public/list',
        {
            name: 'List',
            url: '{{baseUrl}}/orders/list',
            headers: [{ key: 'Authorization', value: 'Bearer {{token}}', enabled: true }],
        },
        ['partner'],
    );
    await fixture.request(
        'orders/public/audit',
        { name: 'Audit', url: '{{baseUrl}}/internal/audit', description: `Needs ${SECRET}.` },
        ['internal'],
    );
}

/** What a script of a request says: a mark to look for in what an export writes. */
export const SCRIPT = 'pm.environment.set("seen", "yes")';

/** The second environment of Request, with its own address, beside the one of the fixture. */
export async function seedProduction(fixture: CliFixture): Promise<void> {
    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'prod',
            name: 'Production',
            variables: [
                { name: 'baseUrl', value: 'https://api.orders.test', enabled: true, secret: false },
            ],
        }),
    );
}

/** The docs of Request: how to begin, and what an error looks like. */
export async function seedDocs(fixture: CliFixture): Promise<void> {
    const docs = [
        { name: 'errors.md', title: 'Errors', body: 'Every error has a `code`.\n' },
        { name: 'getting-started.md', title: 'Getting started', body: 'Ask for a key.\n' },
    ];

    for (const { name, title, body } of docs) {
        await createDoc(fixture.root, WORKSPACE, { name, title });
        await writeDoc(fixture.root, WORKSPACE, name, body);
    }
}

/** The secret of the environment as a run would hold it: known to the session, never on disk. */
export async function seedSecret(fixture: CliFixture): Promise<void> {
    await writeEnvironment(
        fixture.root,
        WORKSPACE,
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                { name: 'baseUrl', value: fixture.origin, enabled: true, secret: false },
                { name: 'token', value: SECRET, enabled: true, secret: true },
            ],
        }),
    );
    rememberSessionSecrets([SECRET]);
}

/** Chat of Realtime: a connection, and an events collection with one message. */
export async function seedChat(fixture: CliFixture): Promise<void> {
    const root = fixture.realtimeRoot;

    await createConnection(root, 'chat', {
        id: 'live',
        name: 'Live',
        transport: 'websocket',
        url: 'wss://chat.test/socket',
        headers: [],
    });
    await createCollection(root, 'chat', { id: 'events', name: 'Events' });
    await createCollectionItem(root, 'chat', 'events', {
        id: 'join',
        kind: 'message',
        name: 'Join',
    });
    await writeItem(root, 'chat', 'events/join', {
        kind: 'message',
        name: 'Join',
        tags: ['partner'],
        body: { channel: 'room:join', payload: '{"room":"{{room}}"}', payloadType: 'json' },
    });
}

/** The one place an address names, found in the repos of both apps of the fixture. */
export async function targetOf(fixture: CliFixture, address: string): Promise<OneTarget> {
    const repos = [fixture.root, fixture.realtimeRoot].map((root) => ({
        origin: 'Local',
        id: root,
        root,
        commits: true,
    }));
    const found = await repoWorkspaces(repos, captured());
    const named = nameAddress(address);

    return oneTarget(await addressTargets(found, named), address);
}

/** What an export asks when nothing is: every item, the document as the workspace says it. */
export const EVERY: Omit<ExportAsk, 'format'> = {
    tags: [],
    excludeTags: [],
    title: null,
    docVersion: null,
    envs: [],
    docs: [],
    connections: [],
    without: [],
    variables: 'keep',
    out: null,
    jsonDocument: false,
};

/** The text of every file an export writes, joined: what a search for a value has to cover. */
export async function exportedText(
    fixture: CliFixture,
    address: string,
    format: string,
    ask: Partial<Omit<ExportAsk, 'format'>> = {},
): Promise<string> {
    const { files } = await exportFiles(await targetOf(fixture, address), {
        ...EVERY,
        ...ask,
        format,
    });

    return files.map((file) => file.text).join('\n');
}
