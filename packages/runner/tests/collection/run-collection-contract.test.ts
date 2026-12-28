import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createModel } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { type RunFixture, startRunFixture, WORKSPACE } from './support/run-fixture.js';

let fixture: RunFixture;

/** An example of the 200 the server answers, whose schema asks for `key`. */
function documented(key: string) {
    const schema = JSON.stringify({ type: 'object', required: [key] });

    return {
        url: '{{baseUrl}}/echo',
        examples: [
            { name: 'OK', status: '200', contentType: 'application/json', body: '', schema },
        ],
    };
}

beforeEach(async () => {
    fixture = await startRunFixture();
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [kept, broken]\n');
    await fixture.request('orders/kept', documented('method'));
    await fixture.request('orders/broken', documented('total'));
});

afterEach(async () => {
    await fixture.stop();
});

describe('a run that checks what each request documents', () => {
    it('tells the contract of each step and counts the ones that differ, failing none', async () => {
        const run = await fixture.run({ path: 'orders', contract: true });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [
                    { contract: { result: 'matches', example: 'OK' }, passed: true },
                    {
                        contract: {
                            result: 'differs',
                            differences: [{ field: '/total', got: 'missing' }],
                        },
                        passed: true,
                        verified: false,
                    },
                ],
                totals: { requests: 2, failed: 0, differs: 1 },
                passed: true,
            },
        });
    });

    it('fails the step that differs when it is strict', async () => {
        const run = await fixture.run({ path: 'orders', contract: true, strict: true });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ passed: true }, { failure: 'contract', passed: false }],
                totals: { failed: 1, differs: 1 },
                passed: false,
            },
        });
    });

    it('names what else a strict run holds against an answer', async () => {
        await fixture.request('orders/kept', {
            ...documented('method'),
            method: 'POST',
            body: { type: 'json', content: '{"total":"ten"}' },
            bodySchema: '{"type":"object","properties":{"total":{"type":"integer"}}}',
        });
        await fixture.request('orders/broken', {
            url: '{{baseUrl}}/echo',
            examples: [
                {
                    name: 'Made',
                    status: '201',
                    contentType: '',
                    body: '',
                    schema: '{"type":"object"}',
                },
            ],
        });

        const run = await fixture.run({ path: 'orders', contract: true, strict: true });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [{ failure: 'contract-sent-body' }, { failure: 'contract-undocumented' }],
                passed: false,
            },
        });
    });

    it('says nothing of a contract unless asked, strict or not', async () => {
        const run = await fixture.run({ path: 'orders', strict: true });
        const value = run.ok ? run.value : undefined;

        expect(value?.passed).toBe(true);
        expect(value?.steps[0]).not.toHaveProperty('contract');
        expect(value?.totals).not.toHaveProperty('differs');
    });

    it('has no contract for a request no answer came to', async () => {
        await fixture.request('orders/kept', { url: 'http://127.0.0.1:1/' });

        const run = await fixture.run({ path: 'orders/kept', contract: true });
        const value = run.ok ? run.value : undefined;

        expect(value?.steps[0]).not.toHaveProperty('contract');
        expect(value?.totals).toMatchObject({ differs: 0 });
    });
});

describe('a run over a request whose documentation calls a model', () => {
    it('judges the answer and the body that left by the model of the workspace', async () => {
        await createModel(fixture.server.root, WORKSPACE, {
            name: 'Echo',
            schema: '{"type":"object","required":["total"]}',
        });
        await fixture.request('orders/kept', {
            url: '{{baseUrl}}/echo',
            method: 'POST',
            body: { type: 'json', content: '{}' },
            bodySchema: '{"$ref":"Echo"}',
            examples: [
                {
                    name: 'OK',
                    status: '200',
                    contentType: 'application/json',
                    body: '',
                    schema: '{"$ref":"Echo"}',
                },
            ],
        });

        const run = await fixture.run({ path: 'orders/kept', contract: true });
        const missing = [{ field: '/total', got: 'missing' }];

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [
                    {
                        contract: {
                            result: 'differs',
                            differences: missing,
                            sentBody: { differences: missing },
                        },
                    },
                ],
            },
        });
    });
});

describe('a script of a request that checks an answer against a model', () => {
    it('fails the case when the answer does not meet the model', async () => {
        await createModel(fixture.server.root, WORKSPACE, {
            name: 'Echo',
            schema: '{"type":"object","required":["total"]}',
        });
        await fixture.request('orders/kept', {
            url: '{{baseUrl}}/echo',
            scripts: {
                onResponse: {
                    source: 'mandor.test("shape", () => mandor.response.to.have.jsonSchema({ $ref: "Echo" }));',
                },
            },
        });

        const run = await fixture.run({ path: 'orders/kept' });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [
                    {
                        tests: [
                            {
                                name: 'shape',
                                passed: false,
                                message: expect.stringContaining('total') as unknown,
                            },
                        ],
                    },
                ],
            },
        });
    });
});

describe('the models of the scripts of a run', () => {
    const checks = {
        url: '{{baseUrl}}/echo',
        scripts: {
            onResponse: {
                source: 'mandor.test("shape", () => mandor.response.to.have.jsonSchema({ $ref: "Echo" }));',
            },
        },
    };

    it('are read once, so every request of it is judged by the same', async () => {
        const { root } = fixture.server;

        await createModel(root, WORKSPACE, { name: 'Echo', schema: '{"required":["total"]}' });
        await fixture.request('orders/kept', checks);
        await fixture.request('orders/broken', checks);
        let arrived = 0;

        fixture.onArrive(() => {
            arrived += 1;

            // Between the two requests the model stops asking for anything.
            if (arrived === 2) {
                const file = join(root, 'workspaces', WORKSPACE, 'models', 'Echo.model.yaml');

                writeFileSync(file, 'schema: "{}"\n');
            }
        });

        const run = await fixture.run({ path: 'orders' });
        const failed = { tests: [{ name: 'shape', passed: false }] };

        expect(run).toMatchObject({ ok: true, value: { steps: [failed, failed] } });
        expect(arrived).toBe(2);
    });
});

describe('a run over a collection that writes responses for all its requests', () => {
    beforeEach(async () => {
        await createModel(fixture.server.root, WORKSPACE, {
            name: 'Failure',
            schema: '{"type":"object","required":["code"]}',
        });
        await fixture.file(
            'shared/collection.yaml',
            [
                'name: Shared',
                'order: [plain]',
                'responses:',
                '  - name: Fine',
                "    status: '200'",
                '    contentType: application/json',
                "    body: ''",
                '    schema: \'{"$ref":"Failure"}\'',
                '',
            ].join('\n'),
        );
        await fixture.request('shared/plain', { url: '{{baseUrl}}/echo' });
    });

    it('judges each answer by them, their models included, and says where they are', async () => {
        const run = await fixture.run({ path: 'shared', contract: true, strict: true });

        expect(run).toMatchObject({
            ok: true,
            value: {
                steps: [
                    {
                        contract: {
                            result: 'differs',
                            example: 'Fine',
                            from: 'Shared',
                            differences: [{ field: '/code', got: 'missing' }],
                        },
                        failure: 'contract',
                    },
                ],
            },
        });
    });
});
