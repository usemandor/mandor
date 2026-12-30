import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { type CliFixture, startCliFixture } from '../support/cli-fixture.js';
import {
    SECRET,
    seedChat,
    seedExportable,
    seedProduction,
    seedSecret,
} from '../support/export-seed.js';
import { type McpSession, startMcpSession } from '../support/mcp-session.js';

let fixture: CliFixture;
let session: McpSession;
let path: string;

const LEFT_OUT = z.array(z.object({ why: z.string(), names: z.array(z.string()) }));

const ANSWER = z.object({
    written: z.array(z.string()),
    bytes: z.number(),
    operations: z.number(),
    notWritten: LEFT_OUT,
    partly: LEFT_OUT,
    missingModels: z
        .array(z.object({ name: z.string(), calledBy: z.array(z.string()) }))
        .optional(),
    missingResponses: z
        .array(z.object({ name: z.string(), calledBy: z.array(z.string()) }))
        .optional(),
    leftAsVariables: z.array(z.string()).optional(),
    madeOnEverySend: z.array(z.string()).optional(),
    asText: z.object({ names: z.array(z.string()), hint: z.string() }).optional(),
    variablesInExamples: z
        .object({ names: z.array(z.string()), where: z.array(z.string()), hint: z.string() })
        .optional(),
    connectionsLeftOut: z.object({ names: z.array(z.string()), hint: z.string() }).optional(),
});

beforeEach(async () => {
    fixture = await startCliFixture();
    await seedExportable(fixture);
    await seedProduction(fixture);
    await seedSecret(fixture);
    await fixture.request('orders/again', { name: 'Again', url: '{{baseUrl}}/orders/list' });
    session = await startMcpSession(fixture.appData);
    path = join(dirname(fixture.root), 'openapi.json');
});

afterEach(async () => {
    await session.close();
    await fixture.stop();
});

function exported(extra: Record<string, unknown> = {}) {
    return session.json(
        'export_document',
        { workspace: 'Payments', format: 'openapi', path, ...extra },
        ANSWER,
    );
}

describe('exporting a document from an agent', () => {
    it('writes the document where asked and tells its size, operations and what did not fit', async () => {
        const answer = await exported();
        const text = await readFile(path, 'utf8');

        expect(answer.written).toEqual([path]);
        expect(answer.bytes).toBe(Buffer.byteLength(text));
        expect(answer.operations).toBe(3);
        expect(answer.notWritten).toEqual([
            { why: 'routeNotWritten', names: ['Orders/GET Again'] },
        ]);
        expect(JSON.parse(text)).toMatchObject({ openapi: '3.1.0' });
        expect(text).not.toContain(SECRET);
    });

    it('names the variables its examples still show, unless their schema has an example', async () => {
        await fixture.request('orders/book', {
            name: 'Book',
            method: 'POST',
            url: '{{baseUrl}}/books',
            headers: [{ key: 'X-Branch', value: '{{branch}}', enabled: true }],
            body: { type: 'json', content: '{"bookId": "{{bookId}}"}' },
            bodySchema:
                '{"type":"object","properties":{"bookId":{"type":"string","examples":["b1"]}}}',
        });

        const kept = await exported();
        const resolved = await exported({ variables: 'resolve', overwrite: true });

        expect(kept.variablesInExamples).toMatchObject({
            names: ['branch'],
            where: ['POST /books'],
        });
        expect(kept.variablesInExamples?.hint).toContain('variables: "resolve"');
        expect(resolved.variablesInExamples).toBeUndefined();
    });

    it('names the connections a collection went without, and none of a whole workspace', async () => {
        await seedChat(fixture);
        const asked = { format: 'asyncapi', overwrite: true };

        const collection = await session.json(
            'export_document',
            { id: 'chat/events', path, ...asked },
            ANSWER,
        );
        const whole = await exported({ workspace: 'Chat', ...asked });

        expect(collection.connectionsLeftOut).toMatchObject({ names: ['Live'] });
        expect(collection.connectionsLeftOut?.hint).toContain('connections');
        expect(whole.connectionsLeftOut).toBeUndefined();
    });

    it('names each model the document calls and does not have, with what calls it', async () => {
        await fixture.request('orders/size', {
            name: 'Size',
            url: '{{baseUrl}}/size',
            examples: [
                { name: 'ok', status: '200', contentType: '', body: '', schema: '{"$ref":"Zeta"}' },
            ],
        });

        const answer = await exported();

        expect(answer.written).toEqual([path]);
        expect(answer.missingModels).toEqual([{ name: 'Zeta', calledBy: ['Orders/GET Size'] }]);
    });

    it('names each shared response the requests call and nobody has', async () => {
        await fixture.request('orders/size', {
            name: 'Size',
            url: '{{baseUrl}}/size',
            examples: [{ name: 'Gone', $ref: 'Gone', status: '', contentType: '', body: '' }],
        });

        const answer = await exported();

        expect(answer.written).toEqual([path]);
        expect(answer.missingResponses).toEqual([{ name: 'Gone', calledBy: ['Orders/GET Size'] }]);
    });

    it('writes the values of an environment when asked, naming what stays a variable', async () => {
        const answer = await exported({ variables: 'resolve', environment: 'Local' });
        const text = await readFile(path, 'utf8');

        expect(text).toContain(fixture.origin);
        expect(text).not.toContain(SECRET);
        expect(answer.leftAsVariables).toEqual(['token']);
    });

    it('names what is made on every send, and what is JSON only once resolved', async () => {
        await fixture.request('orders/size', {
            name: 'Size',
            method: 'POST',
            url: '{{baseUrl}}/size',
            headers: [{ key: 'X-Id', value: '{{$uuid}}', enabled: true }],
            body: { type: 'json', content: '{"size": {{pageSize}}}' },
        });

        const kept = await exported();
        const resolved = await exported({ variables: 'resolve', overwrite: true });

        expect(kept.asText?.names).toEqual(['Orders/Size']);
        expect(kept.asText?.hint).toContain('variables: "resolve"');
        expect(resolved.madeOnEverySend).toEqual(['$uuid']);
        expect(resolved.leftAsVariables).not.toContain('$uuid');
        expect(await readFile(path, 'utf8')).toContain('{{$uuid}}');
    });

    it('never writes over a file that is there unless asked to', async () => {
        await writeFile(path, 'mine');

        const refused = await session.refusal('export_document', {
            workspace: 'Payments',
            format: 'openapi',
            path,
        });

        expect(refused).toContain('overwrite: true');
        expect(await readFile(path, 'utf8')).toBe('mine');
        await exported({ overwrite: true });
        expect(await readFile(path, 'utf8')).toContain('"openapi"');
    });

    it.each([
        [{ path: 'openapi.json' }, 'path must be absolute'],
        [{ format: 'asyncapi' }, 'Mandor Request writes no "asyncapi"'],
        [{ environment: 'Staging' }, 'No environment is named "Staging"'],
    ])('refuses %o saying what would do', async (extra, reason) => {
        const refused = await session.refusal('export_document', {
            workspace: 'Payments',
            format: 'openapi',
            path,
            ...extra,
        });

        expect(refused).toContain(reason);
    });
});
