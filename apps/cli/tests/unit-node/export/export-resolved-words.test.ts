import { createEnvironment } from '@mandor/schema';
import {
    createConnection,
    createDoc,
    writeDefaultEnvironment,
    writeDoc,
    writeEnvironment,
    writeItem,
} from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import { exportedText, SECRET, seedProduction, seedSecret } from '../support/export-seed.js';

let fixture: CliFixture;

/** What a guide or a description says of an address: `{{api_url}}` is a name of the collection. */
const WORDS = {
    guide: 'GET {{api_url}}/guide',
    collection: 'GET {{api_url}}/collection',
    folder: 'GET {{api_url}}/folder',
    request: 'GET {{api_url}}/request',
};

async function writeGuide(root: string, workspace: string, body: string): Promise<void> {
    await createDoc(root, workspace, { name: 'start.md', title: 'Start' });
    await writeDoc(root, workspace, 'start.md', body);
}

beforeEach(async () => {
    fixture = await startCliFixture();
    await fixture.file(
        'codes/collection.yaml',
        `name: Codes\ndescription: "${WORDS.collection}"\nvariables:\n    - { name: api_url, value: "{{baseUrl}}", enabled: true, secret: false }\n`,
    );
    await fixture.file('codes/admin/folder.yaml', `name: Admin\ndescription: "${WORDS.folder}"\n`);
    await writeItem(fixture.root, WORKSPACE, 'codes/admin/list', {
        kind: 'request',
        name: 'List codes',
        tags: [],
        body: {
            method: 'GET',
            url: '{{api_url}}/codes',
            description: `${WORDS.request} with {{token}} as {{nobody}}`,
        },
    });
    await writeGuide(fixture.root, WORKSPACE, `${WORDS.guide}\n`);
});

afterEach(async () => {
    await fixture.stop();
});

describe('the words of a document exported with its variables resolved', () => {
    const ask = { variables: 'resolve' as const, envs: ['Production'], docs: ['Start'] };

    it.each(['guide', 'collection', 'folder', 'request'])(
        'writes the value a request takes into the %s',
        async (place) => {
            await seedProduction(fixture);

            const text = await exportedText(fixture, 'Payments/Codes', 'openapi', ask);

            expect(text).toContain(`GET https://api.orders.test/${place}`);
        },
    );

    it('leaves a secret and a name with no value as they are written', async () => {
        await seedSecret(fixture);

        const text = await exportedText(fixture, 'Payments/Codes', 'openapi', {
            ...ask,
            envs: ['Local'],
        });

        expect(text).toContain(`GET ${fixture.origin}/request with {{token}} as {{nobody}}`);
        expect(text).not.toContain(SECRET);
    });

    it('leaves every name in the words when the variables are kept', async () => {
        const text = await exportedText(fixture, 'Payments/Codes', 'openapi', { docs: ['Start'] });

        expect(Object.values(WORDS).filter((each) => !text.includes(each))).toEqual([]);
    });

    it('writes them in the guides and descriptions of an AsyncAPI too', async () => {
        const root = fixture.realtimeRoot;

        await writeEnvironment(
            root,
            'chat',
            createEnvironment({
                id: 'local',
                name: 'Local',
                variables: [{ name: 'host', value: 'chat.test', enabled: true, secret: false }],
            }),
        );
        await writeDefaultEnvironment(root, 'chat', 'local');
        await createConnection(root, 'chat', {
            id: 'live',
            name: 'Live',
            description: 'Dial {{host}}/connection',
            transport: 'websocket',
            url: 'wss://{{host}}/socket',
            headers: [],
        });
        await writeGuide(root, 'chat', 'Dial {{host}}/guide\n');

        const text = await exportedText(fixture, 'Chat', 'asyncapi', { variables: 'resolve' });

        expect(text).toContain('Dial chat.test/guide');
        expect(text).toContain('Dial chat.test/connection');
    });
});
