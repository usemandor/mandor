import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { SCRIPT_LIMITS } from '@mandor/script';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createScriptVariables } from '@mandor/runner';

import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { approvedScripts } from '../../src/script/approved-scripts.js';
import { registerScriptsHandlers } from '../../src/script/scripts.handlers.js';
import { createScriptsSwitch } from '../../src/script/scripts-switch.js';
import { spyIpc, type IpcSpy } from '../../src/testing/handler-harness.js';

let userData: string;
let ipc: IpcSpy;
let dispose: () => void;

const SCRIPT = {
    workspaceId: 'ws-1',
    level: 'request',
    event: 'onBeforeRequest',
    source: 'console.log(1)',
} as const;

function open(id: string): void {
    setActiveOrigin({ id, name: id, kind: 'local', root: userData });
}

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-scripts-'));
    ipc = spyIpc();
    dispose = registerScriptsHandlers(ipc, {
        approvals: approvedScripts(userData),
        scriptsSwitch: await createScriptsSwitch(userData),
        variables: createScriptVariables(),
    });
    open('local');
});

afterEach(async () => {
    dispose();
    setActiveOrigin(null);
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

async function statusOf(...scripts: object[]): Promise<unknown> {
    const answer = (await ipc.call(CHANNELS.scriptsStatus, { scripts })) as {
        value?: { statuses: string[] };
    };

    return answer.value?.statuses;
}

describe('trusting a workspace', () => {
    const TRUST = { trusted: true, workspaceId: SCRIPT.workspaceId };
    const LATER = { ...SCRIPT, event: 'onResponse', level: 'folder', source: 'later()' };

    async function trusted(): Promise<unknown> {
        const answer = (await ipc.call(CHANNELS.scriptsReadTrust, {
            workspaceId: SCRIPT.workspaceId,
        })) as { value?: { trusted: boolean } };

        return answer.value?.trusted;
    }

    it('takes every script it has or receives, in that workspace of that origin only', async () => {
        expect(await trusted()).toBe(false);
        await ipc.call(CHANNELS.scriptsWriteTrust, TRUST);

        expect(await trusted()).toBe(true);
        expect(await statusOf(SCRIPT, LATER, { ...SCRIPT, workspaceId: 'ws-2' })).toEqual([
            'approved',
            'approved',
            'unapproved',
        ]);

        open('other');
        expect(await trusted()).toBe(false);
        expect(await statusOf(SCRIPT)).toEqual(['unapproved']);
    });

    it('still leaves out a script over the limit', async () => {
        await ipc.call(CHANNELS.scriptsWriteTrust, TRUST);

        const source = 'x'.repeat(SCRIPT_LIMITS.sourceBytes + 1);

        expect(await statusOf({ ...SCRIPT, source })).toEqual(['tooLarge']);
    });

    it('asks again once taken back, save for what the person typed or approved', async () => {
        await ipc.call(CHANNELS.scriptsWriteTrust, TRUST);

        const overForeign = { ...SCRIPT, source: 'b()', previousSource: 'foreign()' };

        await expect(ipc.call(CHANNELS.scriptsApprove, overForeign)).resolves.toMatchObject({
            value: { approved: true },
        });
        await ipc.call(CHANNELS.scriptsApprove, {
            ...SCRIPT,
            source: 'mine()',
            previousSource: '',
        });
        await ipc.call(CHANNELS.scriptsWriteTrust, { ...TRUST, trusted: false });

        expect(await trusted()).toBe(false);
        expect(
            await statusOf({ ...SCRIPT, source: 'b()' }, { ...SCRIPT, source: 'mine()' }, LATER),
        ).toEqual(['unapproved', 'approved', 'unapproved']);
    });

    it('goes with the approvals when they are forgotten', async () => {
        await ipc.call(CHANNELS.scriptsWriteTrust, TRUST);
        await ipc.call(CHANNELS.scriptsForget, {});

        expect(await trusted()).toBe(false);
    });

    it('refuses with no origin open', async () => {
        setActiveOrigin(null);

        await expect(ipc.call(CHANNELS.scriptsWriteTrust, TRUST)).resolves.toMatchObject({
            ok: false,
        });
        await expect(
            ipc.call(CHANNELS.scriptsReadTrust, { workspaceId: 'ws-1' }),
        ).resolves.toMatchObject({ ok: false });
    });
});
