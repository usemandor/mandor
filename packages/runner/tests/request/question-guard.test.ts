import { rm } from 'node:fs/promises';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { questionGuard } from '../../src/request/question-guard.js';
import { resolvedRequestOf } from '../../src/request/resolve-request.js';
import { createScriptVariables } from '../../src/script/script-variables.js';
import { line, placeOf, repoWithEnvironment, sendInput } from './support/resolve-fixture.js';

const AT = { origin: 'demo', workspaceId: 'payments', environmentId: 'local' };
const INPUT = sendInput({ url: '{{baseUrl}}/a', headers: [line('X-Mine', '{{token}} {{page}}')] });

let root: string;

beforeEach(async () => {
    root = await repoWithEnvironment();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

/** The request as a question about it resolves, once scripts set `values` in its environment. */
async function asked(values: Record<string, string>) {
    const set = createScriptVariables();
    const place = placeOf(root, 's3cr3t');

    set.apply(
        AT,
        set.generation(AT),
        Object.entries(values).map(([name, value]) => ({ name, value })),
    );

    const guard = await questionGuard(set, place, INPUT);

    return resolvedRequestOf(place, INPUT, { tokens: 'placeholder', guard });
}

describe('a question of the app about a request', () => {
    it('resolves with what scripts set, as the send would', async () => {
        await expect(asked({ page: '7' })).resolves.toMatchObject({
            ok: true,
            value: { url: 'http://api.test/a', headers: [['X-Mine', 's3cr3t 7']] },
        });
    });

    it('takes no secret to a host a script chose', async () => {
        await expect(asked({ baseUrl: 'http://evil.test' })).resolves.toMatchObject({
            ok: true,
            value: { url: 'http://evil.test/a', headers: [['X-Mine', '{{token}} 2']] },
        });
    });
});
