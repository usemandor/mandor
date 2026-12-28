// The models a script of one send, outside a run, checks an answer against.
import { createModel } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { approvedScripts } from './support/approved-scripts.js';
import { startSendFixture, type SendFixture } from './support/send-fixture.js';

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture(approvedScripts());
});

afterEach(async () => {
    await fixture.stop();
});

describe('a send whose script checks its answer against a model', () => {
    it('is judged by the model as it is at that send', async () => {
        const checks = {
            url: '{{baseUrl}}/echo',
            scripts: {
                onResponse: {
                    source: 'mandor.test("shape", () => mandor.response.to.have.jsonSchema({ $ref: "Echo" }));',
                },
            },
        };
        const settle = () => fixture.send({ url: '{{baseUrl}}/echo' }, { skipScripts: true });
        const tests = () => fixture.told.filter((push) => push.phase === 'response').at(-1)?.tests;

        await createModel(fixture.root, 'payments', {
            name: 'Echo',
            schema: '{"required":["total"]}',
        });
        await fixture.send(checks);
        await settle();

        expect(tests()).toMatchObject([{ name: 'shape', passed: false }]);
    });
});
