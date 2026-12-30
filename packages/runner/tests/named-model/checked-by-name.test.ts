// The checks of a schema that calls a model by name, as each reader of one makes them.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createModel, createWorkspace, writeRepoTree } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { calledModels } from '../../src/named-model/called-models.js';
import { modelsOfRun } from '../../src/named-model/run-models.js';
import { responseContract } from '../../src/request/response-contract.js';
import { textContract } from '../../src/request/schema-verdict.js';
import { sentBodyContract } from '../../src/request/sent-body.js';
import { writtenWarnings } from '../../src/request/written-warnings.js';
import { resolveWsSend } from '../../src/socket/resolve-ws-send.js';
import { answered, example, item } from '../request/support/contract-fixture.js';

const HERO =
    '{"type":"object","required":["id"],"properties":{"id":{"type":"integer","pattern":"a"}}}';
const CALL = '{"$ref": "Hero"}';
const MODELS = new Map([['Hero', HERO]]);
const BOTH = '{"type":"object","required":["name"],"allOf":[{"$ref":"Nobody"}]}';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-called-'));
    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'async' });
    await createModel(root, 'payments', { name: 'Hero', schema: HERO });
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

function sent(text: string) {
    return {
        method: 'POST',
        url: 'http://localhost/heroes',
        headers: [['content-type', 'application/json']] as [string, string][],
        bytes: new TextEncoder().encode(text),
    };
}

function asking(bodySchema: string) {
    return { ...item([]), body: { type: 'json' as const, content: '' }, bodySchema };
}

describe('the models a check reads', () => {
    it('reads them only when one of the texts calls a schema by name', async () => {
        await expect(calledModels(root, 'payments', [CALL])).resolves.toEqual(MODELS);
        await expect(
            calledModels(root, 'payments', [undefined, '{"$ref":"#/$defs/a"}']),
        ).resolves.toEqual(new Map());
    });
});

describe('the models of a run', () => {
    it('are read once, so every request of it is judged by the same', async () => {
        const run = { place: { root }, workspaceId: 'payments' };
        const calling = item([example({ schema: CALL })]);

        await expect(modelsOfRun(run, item([example()]))).resolves.toBeUndefined();
        await expect(modelsOfRun(run, calling)).resolves.toEqual(MODELS);

        await createModel(root, 'payments', { name: 'Later' });

        await expect(modelsOfRun(run, calling)).resolves.toEqual(MODELS);
    });
});

describe('a schema that calls a model', () => {
    it('judges a text by what the model asks', async () => {
        await expect(textContract(CALL, '{"id":1}', MODELS)).resolves.toMatchObject({
            result: 'matches',
        });
        await expect(textContract(CALL, '{}', MODELS)).resolves.toMatchObject({
            result: 'differs',
            differences: [{ field: '/id', got: 'missing' }],
        });
    });

    it('does not pass what a missing model would have asked, and names it', async () => {
        const note = 'No model is called "Nobody", so what it asks was not checked.';

        await expect(textContract('{"$ref":"Nobody"}', '{}')).resolves.toEqual({
            result: 'unchecked',
            note,
        });
        await expect(textContract(BOTH, '{}')).resolves.toMatchObject({
            result: 'differs',
            note,
            differences: [{ field: '/name' }],
        });
    });

    it('judges an answer through the models it is given', async () => {
        const documented = item([example({ schema: CALL })]);
        const beside = { models: MODELS };

        await expect(
            responseContract(documented, answered('{}'), undefined, beside),
        ).resolves.toMatchObject({ result: 'differs', differences: [{ field: '/id' }] });
    });

    it('judges the body that left through them, and tells the one that is missing', async () => {
        await expect(sentBodyContract(asking(CALL), sent('{}'), MODELS)).resolves.toMatchObject({
            differences: [{ field: '/id', got: 'missing' }],
        });
        await expect(sentBodyContract(asking('{"$ref":"Nobody"}'), sent('{}'))).resolves.toEqual({
            differences: [],
            note: 'No model is called "Nobody", so what it asks was not checked.',
        });
    });

    it('marks a message by the model on the disk', async () => {
        const send = (schema: string) =>
            resolveWsSend(
                { root, repo: 'local', readSecret: () => Promise.resolve('') },
                {
                    connectionId: 'echo',
                    workspaceId: 'payments',
                    template: '{}',
                    origin: 'Hero',
                    itemPath: null,
                    schema,
                },
                { environmentId: null, secretsOff: null },
            );

        await expect(send(CALL)).resolves.toMatchObject({ schemaUnmet: true });
        await expect(send('{"$ref":"Nobody"}')).resolves.toMatchObject({ schemaUnchecked: true });
    });

    it('warns a write of the model that is not there and judges its examples by the rest', async () => {
        const body = {
            bodySchema: '{"$ref":"Nobody"}',
            examples: [{ name: 'ok', schema: CALL, body: '{}' }],
        };
        const warnings = await writtenWarnings(
            { kind: 'request', body },
            { root, workspaceId: 'payments' },
        );

        expect(warnings.missingModels).toEqual([{ at: '/bodySchema', name: 'Nobody' }]);
        expect(warnings.exampleMismatches).toMatchObject([{ example: 'ok' }]);
        expect(warnings.schemaErrors).toBeUndefined();
    });

    it('says nothing wrong of a request for what a model it calls writes wrong', async () => {
        await createModel(root, 'payments', { name: 'Error', schema: '{"type":"objeto"}' });

        const warnings = await writtenWarnings(
            { kind: 'request', body: { bodySchema: '{"$ref":"Error"}' } },
            { root, workspaceId: 'payments' },
        );

        expect(warnings.schemaErrors).toBeUndefined();
        expect(warnings.uncheckedModels).toEqual([
            { at: '/bodySchema', name: 'Error', reason: 'its own schema is wrong' },
        ]);
    });

    it('never passes a value by a model that cannot judge it', async () => {
        const models = new Map([['Hero', '{"$schema":"http://json-schema.org/draft-07/schema#"}']]);
        const schema = '{"$schema":"https://json-schema.org/draft/2020-12/schema","$ref":"Hero"}';

        await expect(textContract(schema, '{}', models)).resolves.toEqual({
            result: 'unchecked',
            note:
                'The model "Hero" was not checked: ' +
                'it is written for draft-07 and the schema for 2020-12.',
        });
    });

    it('warns a write of the model that is there and cannot be read, as that', async () => {
        await createModel(root, 'payments', { name: 'Blank' });

        const warnings = await writtenWarnings(
            { kind: 'request', body: { bodySchema: '{"$ref":"Blank"}' } },
            { root, workspaceId: 'payments' },
        );

        expect(warnings.missingModels).toBeUndefined();
        expect(warnings.uncheckedModels).toEqual([
            { at: '/bodySchema', name: 'Blank', reason: 'it cannot be read as a schema' },
        ]);
    });
});
