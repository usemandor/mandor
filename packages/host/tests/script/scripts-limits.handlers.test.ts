import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { createScriptVariables } from '@mandor/runner';
import { runLimitsOf, SCRIPT_LIMITS, type ScriptSettings } from '@mandor/script';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { approvedScripts } from '../../src/script/approved-scripts.js';
import { openScripts, registerScriptsHandlers } from '../../src/script/scripts.handlers.js';
import { createScriptsSwitch } from '../../src/script/scripts-switch.js';
import { silentReporting, spyIpc } from '../../src/testing/handler-harness.js';

let userData: string;

beforeEach(async () => {
    userData = await mkdtemp(join(tmpdir(), 'mandor-scripts-'));
});

afterEach(async () => {
    await rm(userData, { recursive: true, maxRetries: 10, force: true });
});

async function registered(chooseLimits?: (settings: ScriptSettings) => void) {
    const ipc = spyIpc();
    const dispose = registerScriptsHandlers(ipc, {
        approvals: approvedScripts(userData),
        scriptsSwitch: await createScriptsSwitch(userData),
        variables: createScriptVariables(),
        chooseLimits,
    });

    return { ipc, dispose };
}

describe('the limits of the scripts', () => {
    it('takes what the settings offer and refuses anything else', async () => {
        const chosen: ScriptSettings[] = [];
        const { ipc, dispose } = await registered((settings) => {
            chosen.push(settings);
        });

        await expect(
            ipc.call(CHANNELS.scriptsConfigure, { maxSeconds: 30, maxBodyMb: 10 }),
        ).resolves.toEqual({ ok: true, value: {} });

        for (const junk of [undefined, {}, { maxSeconds: 3600, maxBodyMb: 10 }, 'all']) {
            await expect(ipc.call(CHANNELS.scriptsConfigure, junk)).resolves.toMatchObject({
                ok: false,
            });
        }

        expect(chosen).toEqual([{ maxSeconds: 30, maxBodyMb: 10 }]);
        dispose();
    });

    it('takes a choice where no worker runs, and does nothing with it', async () => {
        const { ipc, dispose } = await registered();

        await expect(
            ipc.call(CHANNELS.scriptsConfigure, { maxSeconds: 30, maxBodyMb: 10 }),
        ).resolves.toEqual({ ok: true, value: {} });
        dispose();
    });

    it('starts at those of the factory and follows what is chosen', async () => {
        const opened = await openScripts(userData, 'script-worker.js', silentReporting().logger);

        expect(opened.runLimits?.()).toEqual(SCRIPT_LIMITS);
        opened.chooseLimits?.({ maxSeconds: 60, maxBodyMb: 25 });
        expect(opened.runLimits?.()).toEqual(runLimitsOf({ maxSeconds: 60, maxBodyMb: 25 }));
        opened.close();
    });
});
