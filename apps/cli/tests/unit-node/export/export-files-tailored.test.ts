import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { writtenFormats } from '../../../src/import/app-imports.js';
import { PARTS } from '../../../src/export/tailor-data.js';
import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import {
    exportedText,
    SCRIPT,
    SECRET,
    seedChat,
    seedDocs,
    seedExportable,
    seedProduction,
    seedSecret,
} from '../support/export-seed.js';

let fixture: CliFixture;

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedExportable(fixture);
    await seedProduction(fixture);
    await seedDocs(fixture);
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

describe('an export tailored to a delivery', () => {
    it('carries the title and the version asked in the head of the OpenAPI', async () => {
        const text = await textOf('Payments/Orders', 'openapi', {
            title: 'Orders API',
            docVersion: '3.1.0',
        });

        expect(text).toContain('title: Orders API');
        expect(text).toContain('version: 3.1.0');
        expect(await textOf('Payments/Orders', 'openapi')).toContain('version: 1.0.0');
    });

    it('carries them in the AsyncAPI of Realtime too', async () => {
        const text = await textOf('Chat/Events', 'asyncapi', {
            title: 'Chat API',
            docVersion: '2.0.0',
        });

        expect(text).toContain('title: Chat API');
        expect(text).toContain('version: 2.0.0');
    });

    it('refuses a version for a format that has no place for it', async () => {
        await expect(textOf('Payments', 'postman', { docVersion: '1.2.3' })).rejects.toThrow(
            'postman has no place for a version: only openapi and asyncapi have one.',
        );
        await expect(textOf('Payments', 'mandor', { docVersion: '1.2.3' })).rejects.toBeInstanceOf(
            UsageError,
        );
    });

    it('writes one server for the one environment kept, and all of them otherwise', async () => {
        const all = await textOf('Payments/Orders', 'openapi');
        const kept = await textOf('Payments/Orders', 'openapi', { envs: ['Production'] });

        expect(all).toContain('https://api.orders.test');
        expect(all).toContain(fixture.origin);
        expect(kept).toContain('https://api.orders.test');
        expect(kept).not.toContain(fixture.origin);
        expect(kept.match(/^ {2}- url:/gmu)).toHaveLength(1);
    });

    it('refuses an environment the workspace does not have, and names the ones it has', async () => {
        await expect(textOf('Payments', 'openapi', { envs: ['Staging'] })).rejects.toThrow(
            'No environment is named "Staging". The workspace has: Local, Production.',
        );
    });

    it('puts the docs that are named in the description of a collection, in their order', async () => {
        const plain = await textOf('Payments/Orders', 'openapi');
        const told = await textOf('Payments/Orders', 'openapi', {
            docs: ['Getting started', 'errors'],
        });

        expect(plain).not.toContain('Ask for a key.');
        expect(told).toContain('Ask for a key.');
        expect(told.indexOf('# Getting started')).toBeLessThan(told.indexOf('# Errors'));
    });

    it('puts the docs of a whole workspace unless some are named or none is wanted', async () => {
        const all = await textOf('Payments', 'openapi');
        const one = await textOf('Payments', 'openapi', { docs: ['Errors'] });

        expect(all).toContain('# Getting started');
        expect(all).toContain('# Errors');
        expect(one).not.toContain('# Getting started');
        expect(one).toContain('# Errors');
        expect(await textOf('Payments', 'openapi', { without: ['docs'] })).not.toContain(
            '# Errors',
        );
    });

    it('writes a connection as the server of a collection of messages when it is named', async () => {
        const plain = await textOf('Chat/Events', 'asyncapi');
        const served = await textOf('Chat/Events', 'asyncapi', { connections: ['Live'] });

        expect(plain).not.toContain('chat.test');
        expect(served).toContain('host: chat.test');
    });

    it('refuses what the format would leave out without a word', async () => {
        await expect(textOf('Payments/Orders', 'postman', { docs: ['Errors'] })).rejects.toThrow(
            'postman has no place for the doc "Errors" in the export of a collection.',
        );
        await expect(textOf('Payments', 'postman', { docs: ['Errors'] })).rejects.toThrow(
            'postman has no place for the doc "Errors".',
        );
    });

    it('leaves the scripts out of the file of Mandor when it is asked to', async () => {
        const kept = await textOf('Payments', 'mandor');
        const without = await textOf('Payments', 'mandor', { without: ['scripts'] });

        expect(kept).toContain(SCRIPT);
        expect(without).not.toContain(SCRIPT);
        expect(without).toContain('Create');
    });

    it('leaves the environments out of the file of Mandor when it is asked to', async () => {
        const without = await textOf('Payments', 'mandor', { without: ['environments'] });

        expect(await textOf('Payments', 'mandor')).toContain('Production');
        expect(without).not.toContain('Production');
    });
});

describe('a secret in a tailored export', () => {
    beforeEach(async () => {
        await seedSecret(fixture);
    });

    it('is in no file of any format, whatever is asked of the delivery', async () => {
        const asked: Parameters<typeof exportedText>[3][] = [
            { title: 'Delivery' },
            { without: [...PARTS] },
            { without: ['scripts', 'docs'] },
        ];
        const places = [
            { address: 'Payments', app: 'request' },
            { address: 'Chat', app: 'realtime' },
        ] as const;

        const cases = places.flatMap(({ address, app }) =>
            writtenFormats(app).flatMap(({ id }) => asked.map((ask) => ({ address, id, ask }))),
        );

        for (const { address, id, ask } of cases) {
            const text = await textOf(address, id, ask);

            expect(text, `${id} of ${address}`).not.toContain(SECRET);
        }
    });

    it('is in neither the OpenAPI nor the AsyncAPI with a version and the one environment kept', async () => {
        const kept = await textOf('Payments', 'openapi', {
            docVersion: '1.0.1',
            envs: ['Local'],
        });
        const chat = await textOf('Chat', 'asyncapi', { docVersion: '1.0.1' });

        expect(kept).not.toContain(SECRET);
        expect(chat).not.toContain(SECRET);
    });
});

describe('a saved answer under the name the app gave it', () => {
    it('is described by its status in the OpenAPI, in either language', async () => {
        const answer = { contentType: '', body: 'ok' };

        await fixture.request('orders/named', {
            name: 'Named',
            url: '{{baseUrl}}/named',
            examples: [
                { ...answer, name: 'New example', status: '201' },
                { ...answer, name: 'Nuevo ejemplo (2)', status: '404' },
            ],
        });

        const text = await textOf('Payments/Orders', 'openapi');

        expect(text).toContain('description: Created');
        expect(text).toContain('description: Not Found');
    });
});
