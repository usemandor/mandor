import { runLimitsOf, SCRIPT_LIMITS } from '@mandor/script';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { runChain } from '../../src/script/run-chain.js';
import { createScriptVariables } from '../../src/script/script-variables.js';
import {
    forgetSessionSecrets,
    rememberSessionSecrets,
    sessionSecrets,
} from '../../src/secret/session-secrets.js';
import { PLACE, depsOf, runOf, script } from './fixtures/chain-runs.js';

afterEach(() => {
    forgetSessionSecrets();
});

describe('runChain', () => {
    it('runs each script on the photo the one before left, and keeps what they set', async () => {
        const deps = depsOf();
        const result = await runChain(
            runOf([
                script('mandor.variables.set("a", "1")', 'Shop'),
                script(
                    'console.log(mandor.variables.get("a")); mandor.variables.set("b", "2")',
                    'Orders',
                ),
            ]),
            deps,
        );

        expect(result.logs).toEqual([{ level: 'log', text: '1' }]);
        expect(result.effects).toEqual([
            { kind: 'var', name: 'a', value: '1' },
            { kind: 'var', name: 'b', value: '2' },
        ]);
        expect(deps.variables.values(PLACE)).toEqual({ a: '1', b: '2' });
        expect(result.variables).toEqual([
            { name: 'a', preview: '1' },
            { name: 'b', preview: '2' },
        ]);
        expect(result.error).toBeUndefined();
        expect(deps.started()).toBe(1);
    });

    it('skips a script nobody approved, tells it, and asks for no worker for it', async () => {
        const deps = depsOf({ approvals: { isApproved: () => Promise.resolve(false) } });
        const result = await runChain(runOf([script('mandor.variables.set("a", "1")')]), deps);

        expect(result.skipped).toEqual([
            {
                name: 'Orders',
                level: 'folder',
                event: 'onBeforeRequest',
                bytes: 30,
                source: 'mandor.variables.set("a", "1")',
            },
        ]);
        expect(deps.variables.values(PLACE)).toEqual({});
        expect(deps.started()).toBe(0);
    });

    it('reads the models only for a script that checks a schema', async () => {
        const models = vi.fn(() => Promise.resolve(new Map<string, string>()));
        const checks = 'const none = () => mandor.response.to.have.jsonSchema({})';

        await runChain(runOf([script('1;')], { models }), depsOf());

        expect(models).not.toHaveBeenCalled();

        const result = await runChain(runOf([script(checks)], { models }), depsOf());

        expect(models).toHaveBeenCalledOnce();
        expect(result.error).toBeUndefined();
    });

    it('leaves out a script switched off, as if it were not there', async () => {
        const deps = depsOf();
        const off = { ...script('mandor.variables.set("a", "1")'), enabled: false };
        const result = await runChain(runOf([off]), deps);

        expect(result).toMatchObject({ effects: [], logs: [], skipped: [], switchedOff: 0 });
        expect(deps.started()).toBe(0);
    });

    /** The window says it in its own language from the count: main adds no line of its own. */
    it('runs nothing and asks for no worker while the switch of this machine is off', async () => {
        const deps = depsOf({ scriptsSwitch: { enabled: () => false } });
        const result = await runChain(runOf([script('a()'), script('b()')]), deps);

        expect(result.switchedOff).toBe(2);
        expect(result.logs).toEqual([]);
        expect(deps.started()).toBe(0);
    });

    it('runs none of a chain over the limit of scripts', async () => {
        const deps = depsOf();
        const count = SCRIPT_LIMITS.chainScripts + 1;
        const entries = Array.from({ length: count }, () =>
            script('mandor.variables.set("a", "1")'),
        );
        const result = await runChain(runOf(entries), deps);

        expect(result.logs).toEqual([
            {
                level: 'warn',
                notice: 'chain-too-long',
                params: { scripts: count, limit: SCRIPT_LIMITS.chainScripts },
            },
        ]);
        expect(result.switchedOff).toBe(0);
        expect(deps.started()).toBe(0);
        expect(deps.variables.values(PLACE)).toEqual({});
    });

    it('ends on the first error, says where, and keeps what the scripts before it set', async () => {
        const deps = depsOf();
        const result = await runChain(
            runOf([
                script('mandor.variables.set("a", "1")', 'Shop'),
                script('mandor.variables.set("b", "2"); throw new Error("boom")', 'Orders'),
                script('mandor.variables.set("c", "3")', 'Last'),
            ]),
            deps,
        );

        expect(result.error).toMatchObject({
            message: 'boom',
            level: 'folder',
            event: 'onBeforeRequest',
            name: 'Orders',
        });
        expect(result.effects).toEqual([{ kind: 'var', name: 'a', value: '1' }]);
        expect(deps.variables.values(PLACE)).toEqual({ a: '1' });
    });

    it('keeps nothing of a script whose values do not fit, and says so', async () => {
        const variables = createScriptVariables({ ...SCRIPT_LIMITS, variables: 1 });
        const deps = depsOf({ variables });
        const result = await runChain(
            runOf([script('mandor.variables.set("a", "1"); mandor.variables.set("b", "2")')]),
            deps,
        );

        expect(result.logs).toContainEqual({
            level: 'warn',
            notice: 'variables-full',
        });
        expect(variables.values(PLACE)).toEqual({});
    });

    /** Three of the megabytes a script writes here: past the factory, within what the person chose. */
    it('keeps a body as large as the settings let a script take, and refuses it with fewer', async () => {
        const write = 'mandor.request.body = "x".repeat(3 * 1024 * 1024)';
        const body = { type: 'text', text: '' };
        const request = { method: 'POST', url: 'https://a.test', query: [], headers: [], body };
        const run = { ...runOf([script(write)]), snapshot: { variables: [], request } };
        const withMb = (maxBodyMb: number) =>
            runChain(run, depsOf({ runLimits: () => runLimitsOf({ maxSeconds: 5, maxBodyMb }) }));
        const [kept, refused] = [await withMb(5), await withMb(2)];

        expect(kept.logs).toEqual([]);
        expect(kept.effects).toHaveLength(1);
        expect(kept.effects[0]?.value).toHaveLength(3 * 1024 * 1024);
        expect(refused.effects).toEqual([]);
        expect(refused.logs).toEqual([
            {
                level: 'warn',
                notice: 'effects-text-too-large',
                params: { limit: SCRIPT_LIMITS.payloadBytes },
            },
        ]);
    });

    it('writes down a trap of the engine, and the person sees the error all the same', async () => {
        const trap = { message: 'unreachable', errorName: 'EngineTrap' };
        const deps = depsOf({
            startChain: () => ({
                run: () => Promise.resolve({ ok: false, error: trap }),
                close: () => undefined,
            }),
        });
        const result = await runChain(runOf([script('a()')]), deps);

        expect(result.error).toMatchObject({ ...trap, name: 'Orders', level: 'folder' });
        expect(deps.lines).toEqual([
            [
                'error',
                'the engine of scripts trapped in onBeforeRequest of the folder Orders: unreachable',
            ],
        ]);
    });

    it('hides the secrets of the session in every line, test, error and value that leaves', async () => {
        rememberSessionSecrets(['s3cr3t']);

        const deps = depsOf();
        const result = await runChain(
            runOf([
                script(
                    'mandor.variables.set("t", "s3cr3t"); console.log("s3cr3t"); mandor.test("s3cr3t", () => {})',
                ),
                script('throw new Error("s3cr3t")'),
            ]),
            deps,
        );

        expect(result.error).toBeDefined();
        expect(result.variables.map(({ name }) => name)).toEqual(['t']);
        expect(result.tests).toHaveLength(1);
        // The effects stay in main: they carry the value the send needs, and never reach the window.
        const { effects, ...leaves } = result;

        expect(effects).toEqual([{ kind: 'var', name: 't', value: 's3cr3t' }]);
        expect(JSON.stringify(leaves)).not.toContain('s3cr3t');
    });

    /** The name says it, not the value: nobody had seen this one before the script set it. */
    it('hides the value a script sets under a name marked secret, wherever it leaves', async () => {
        const deps = depsOf();
        const result = await runChain(
            runOf(
                [
                    script(
                        'mandor.variables.set("token", "fr3sh-value"); console.log("fr3sh-value")',
                    ),
                ],
                { secretNames: ['token'] },
            ),
            deps,
        );
        const { effects, ...leaves } = result;

        expect(effects).toEqual([{ kind: 'var', name: 'token', value: 'fr3sh-value' }]);
        expect(deps.variables.values(PLACE)).toEqual({ token: 'fr3sh-value' });
        expect(JSON.stringify(leaves)).not.toContain('fr3sh-value');
        expect(sessionSecrets()).toContain('fr3sh-value');
    });
});
