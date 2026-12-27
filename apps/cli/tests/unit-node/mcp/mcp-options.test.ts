import { describe, expect, it } from 'vitest';

import { UsageError } from '../../../src/cli/usage-error.js';
import { mcpOptions } from '../../../src/mcp/mcp-options.js';
import { NOTHING } from '../support/mcp-session.js';

describe('the options of mandor mcp', () => {
    it('reads nothing as every origin of this machine, and nothing allowed', () => {
        expect(mcpOptions([])).toEqual({
            repos: [],
            origin: null,
            app: null,
            allow: NOTHING,
            help: false,
        });
    });

    it('reads every option, --repo as many times as it is written', () => {
        const args = ['--repo', 'a', '--repo', 'b', '--origin', 'Local', '-h'];

        expect(
            mcpOptions([...args, '--allow-execute', '--allow-secrets-env', '--allow-scripts']),
        ).toEqual({
            repos: ['a', 'b'],
            origin: 'Local',
            app: null,
            allow: { execute: true, secretsEnv: true, scripts: true },
            help: true,
        });
    });

    it('opens each permission on its own', () => {
        expect(mcpOptions(['--allow-execute']).allow).toEqual({ ...NOTHING, execute: true });
    });

    /** Without sending, a secret or a script has nowhere to go: the person believed otherwise. */
    it.each([['--allow-secrets-env'], ['--allow-scripts']])(
        'refuses %s without --allow-execute, and says what to add',
        (flag) => {
            expect(() => mcpOptions([flag])).toThrow(/add --allow-execute/u);
        },
    );

    /** The one value an installed plugin hands over: it says all a person lets the server do. */
    it.each([
        ['write', NOTHING],
        ['send', { ...NOTHING, execute: true }],
        ['test', { execute: true, secretsEnv: false, scripts: true }],
        ['test-secrets', { execute: true, secretsEnv: true, scripts: true }],
    ])('reads --permission %s', (level, allow) => {
        expect(mcpOptions(['--permission', level]).allow).toEqual(allow);
    });

    /** A plugin whose option was never filled in hands the text of the reference itself. */
    it.each([['all'], ['Test'], [''], ['toString'], ['${user_config.permission}']])(
        'refuses --permission "%s", and names the values there are',
        (level) => {
            expect(() => mcpOptions([`--permission=${level}`])).toThrow(UsageError);
            expect(() => mcpOptions([`--permission=${level}`])).toThrow(
                /write, send, test or test-secrets/u,
            );
        },
    );

    it.each([['--allow-execute'], ['--allow-secrets-env'], ['--allow-scripts']])(
        'refuses --permission beside %s, so neither opens more than the other says',
        (flag) => {
            expect(() => mcpOptions(['--permission', 'write', flag])).toThrow(/write it alone/u);
        },
    );

    it('refuses --permission written twice, so the last one does not win', () => {
        const args = ['--permission', 'write', '--permission', 'test-secrets'];

        expect(() => mcpOptions(args)).toThrow(/once/u);
    });

    /** Stdout is the protocol: a word an agent passed by mistake must fail before serving. */
    it.each([{ args: ['Payments'] }, { args: ['--json'] }, { args: ['--origin'] }])(
        'refuses $args as a command written wrong',
        ({ args }) => {
            expect(() => mcpOptions(args)).toThrow(UsageError);
        },
    );
});
