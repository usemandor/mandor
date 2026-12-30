import { createCollectionFolder, createModel, createResponses } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { exportFiles } from '../../../src/export/export-files.js';
import { writtenFormats } from '../../../src/import/app-imports.js';
import { type CliFixture, startCliFixture, WORKSPACE } from '../support/cli-fixture.js';
import {
    EVERY,
    exportedText,
    SECRET,
    seedChat,
    seedExportable,
    seedSecret,
    targetOf,
} from '../support/export-seed.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedExportable(fixture);
    await seedChat(fixture);
});

afterEach(async () => {
    await fixture.stop();
});

function textOf(
    address: string,
    format: string,
    ask: Parameters<typeof exportedText>[3] = {},
): Promise<string> {
    return exportedText(fixture, address, format, ask);
}

describe('the files of an export', () => {
    it('is the OpenAPI of the folder an address names, and of nothing outside it', async () => {
        const text = await textOf('Payments/Orders/Public', 'openapi');

        expect(text).toContain('/orders/list');
        expect(text).toContain('/internal/audit');
        expect(text).not.toContain('Create');
    });

    it('is one request when the address names one', async () => {
        const text = await textOf('Payments/Orders/Public/List', 'openapi');

        expect(text).toContain('/orders/list');
        expect(text).not.toContain('/internal/audit');
    });

    it('is the whole workspace when the address names the workspace', async () => {
        const text = await textOf('Payments', 'openapi');

        expect(text).toContain('/orders/list');
        expect(text).toContain('/internal/audit');
        expect(text).toContain('Create');
    });

    it('keeps the requests the tags let through, as `mandor run` does', async () => {
        const only = await textOf('Payments/Orders', 'openapi', {
            tags: ['partner'],
            excludeTags: [],
        });
        const without = await textOf('Payments/Orders', 'openapi', {
            tags: [],
            excludeTags: ['internal'],
        });

        expect(only).toContain('/orders/list');
        expect(only).not.toContain('/internal/audit');
        expect(without).toContain('/orders/list');
        expect(without).not.toContain('/internal/audit');
        expect(without).toContain('Create');
    });

    it('keeps an empty folder under what it names, unless tags choose the requests', async () => {
        const empty = { id: 'later', name: 'Later' };

        await createCollectionFolder(fixture.root, WORKSPACE, 'orders', empty);

        await expect(textOf('Payments/Orders', 'mandor')).resolves.toContain('name: Later');
        await expect(textOf('Payments/Orders/Public', 'mandor')).resolves.not.toContain('Later');
        await expect(
            textOf('Payments/Orders', 'mandor', { tags: ['partner'], excludeTags: [] }),
        ).resolves.not.toContain('Later');
        await expect(textOf('Payments/Orders/Later', 'mandor')).rejects.toThrow(
            'Nothing to export',
        );
    });

    it('takes every model with the whole workspace, and part of it the ones it calls', async () => {
        await createModel(fixture.root, WORKSPACE, { name: 'Order', schema: '{"type":"object"}' });
        await createModel(fixture.root, WORKSPACE, { name: 'Spare', schema: '{"type":"string"}' });
        await fixture.request('orders/public/pay', {
            name: 'Pay',
            method: 'POST',
            url: '{{baseUrl}}/pay',
            body: { type: 'json', content: '{}' },
            bodySchema: '{"$ref":"Order"}',
        });

        const whole = await textOf('Payments', 'openapi');
        const part = await textOf('Payments/Orders/Public', 'openapi');

        expect(whole).toContain('#/components/schemas/Order');
        expect(whole).toContain('Spare:');
        expect(part).toContain('#/components/schemas/Order');
        expect(part).not.toContain('Spare:');
    });

    it('takes every shared response with the whole workspace, and part of it the ones it calls', async () => {
        await createResponses(fixture.root, WORKSPACE, [
            { name: 'Missing', status: '404' },
            { name: 'Spare', status: '409' },
        ]);
        await fixture.request(
            'orders/public/pay',
            {
                name: 'Pay',
                url: '{{baseUrl}}/pay',
                examples: [
                    { name: 'Missing', status: '', contentType: '', body: '', $ref: 'Missing' },
                ],
            },
            ['paying'],
        );

        const whole = await textOf('Payments', 'openapi');
        const part = await textOf('Payments/Orders/Public', 'openapi');
        const tagged = await textOf('Payments', 'openapi', { tags: ['paying'], excludeTags: [] });

        expect(whole).toContain('Spare:');

        for (const cut of [part, tagged]) {
            expect(cut).toContain('#/components/responses/Missing');
            expect(cut).not.toContain('Spare');
        }
    });

    it('is the file of Mandor itself for a whole workspace of Realtime, connections and all', async () => {
        const text = await textOf('Chat', 'mandor');

        expect(text).toContain('Live');
        expect(text).toContain('wss://chat.test/socket');
        expect(text).toContain('Join');
    });

    it('is the AsyncAPI of a collection of Realtime', async () => {
        const text = await textOf('Chat/Events', 'asyncapi');

        expect(text).toContain('asyncapi');
        expect(text).toContain('room:join');
    });

    it('is as many files as the format writes: Bruno puts one request in each', async () => {
        const { files } = await exportFiles(await targetOf(fixture, 'Payments'), {
            ...EVERY,
            format: 'bruno',
        });

        expect(files.length).toBeGreaterThan(1);
        expect(new Set(files.map((file) => file.path)).size).toBe(files.length);
    });

    it('is refused for a format the app does not write, and says which it writes', async () => {
        await expect(textOf('Payments', 'har')).rejects.toThrow(
            'Mandor Request writes no "har". It writes: openapi, postman, insomnia, bruno, mandor.',
        );
        await expect(textOf('Chat', 'openapi')).rejects.toThrow(
            'Mandor Realtime writes no "openapi". It writes: asyncapi, insomnia, bruno, mandor.',
        );
        await expect(textOf('Payments', 'har')).rejects.toBeInstanceOf(UsageError);
    });

    it('is refused when no request or message is left once the tags are asked', async () => {
        await expect(
            textOf('Payments/Orders', 'openapi', { tags: ['nobody'], excludeTags: [] }),
        ).rejects.toThrow('Nothing to export: no request or message matches.');
    });
});

describe('a secret in an export', () => {
    beforeEach(async () => {
        await seedSecret(fixture);
    });

    it('is in no file of any format either app writes, nor its variable given a value', async () => {
        const places = [
            { address: 'Payments', app: 'request' },
            { address: 'Payments/Orders', app: 'request' },
            { address: 'Chat', app: 'realtime' },
        ] as const;

        for (const { address, app } of places) {
            for (const { id } of writtenFormats(app)) {
                const text = await textOf(address, id);

                expect(text, `${id} of ${address}`).not.toContain(SECRET);
            }
        }
    });

    it('is left as the variable it is called, written as the request wrote it', async () => {
        const text = await textOf('Payments', 'mandor');

        expect(text).toContain('{{token}}');
        expect(text).not.toContain(SECRET);
    });
});
