// eslint-disable-next-line no-restricted-imports -- the test takes the engine away to see the program bring it
import { setFlagsFromString } from 'node:v8';

import { afterEach, describe, expect, it, vi } from 'vitest';

import manifest from '../../package.json' with { type: 'json' };
import { EXIT_CODE } from '../../src/cli/exit-code.js';
import { startCliFixture } from './support/cli-fixture.js';

const ARGV = process.argv;

/** A write that keeps the text and answers its callback, as a stream does once it is flushed. */
function keptWrite(written: string[]) {
    return (chunk: string | Uint8Array, ...rest: unknown[]): boolean => {
        const done = rest.find((each): each is () => void => typeof each === 'function');

        written.push(String(chunk));
        done?.();

        return true;
    };
}

/** Takes away the listeners the loaded program left on stdout: here it never exits to drop them. */
function dropErrorListeners(calls: readonly Parameters<typeof process.stdout.on>[]): void {
    for (const [event, listener] of calls) {
        if (event === 'error') {
            process.stdout.off('error', listener);
        }
    }
}

afterEach(() => {
    process.argv = ARGV;
    vi.restoreAllMocks();
});

describe('the program', () => {
    /** It is the one file that touches the process: it is loaded whole, and its exit is caught. */
    it('prints the version of its manifest and exits 0 once its output is written', async () => {
        const written: string[] = [];
        const listeners = process.listenerCount('SIGINT');

        vi.spyOn(process.stdout, 'write').mockImplementation(keptWrite(written));
        vi.spyOn(process, 'exit').mockImplementation((code) => {
            throw new Error(`exit ${String(code)}`);
        });
        process.argv = [ARGV[0] ?? 'node', 'mandor', '--version'];

        await expect(import('../../src/mandor.js')).rejects.toThrow('exit 0');
        expect(written.join('')).toBe(`${manifest.version}\n`);
        expect(process.listenerCount('SIGINT')).toBe(listeners);
    });

    /** A pattern of a schema someone else wrote is judged, and never for ever. */
    it('turns on the linear regex engine before it runs anything', async () => {
        vi.resetModules();
        vi.spyOn(process.stdout, 'write').mockImplementation(keptWrite([]));
        vi.spyOn(process, 'exit').mockImplementation((code) => {
            throw new Error(`exit ${String(code)}`);
        });
        process.argv = [ARGV[0] ?? 'node', 'mandor', '--version'];
        setFlagsFromString('--no-enable-experimental-regexp-engine');

        expect(() => new RegExp('only-the-linear-engine', 'l')).toThrow(SyntaxError);
        await expect(import('../../src/mandor.js')).rejects.toThrow('exit 0');
        expect(new RegExp('only-the-linear-engine', 'l').flags).toBe('l');
    });

    /** A reader that leaves early, as `mandor ls | head -1` does, closes the pipe: no crash. */
    it('keeps its exit code when the reader of its output goes away', async () => {
        const closed = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
        const on = vi.spyOn(process.stdout, 'on');

        vi.resetModules();
        vi.spyOn(process.stdout, 'write').mockImplementation((_chunk, ...rest: unknown[]) => {
            const done = rest.find(
                (each): each is (error: Error) => void => typeof each === 'function',
            );

            process.stdout.emit('error', closed);
            done?.(closed);

            return false;
        });
        vi.spyOn(process, 'exit').mockImplementation((code) => {
            throw new Error(`exit ${String(code)}`);
        });
        process.argv = [ARGV[0] ?? 'node', 'mandor', '--version'];

        await expect(import('../../src/mandor.js')).rejects.toThrow('exit 0');

        dropErrorListeners(on.mock.calls);
    });

    /**
     * A CI job cancelled, or a container stopped, sends SIGTERM; a terminal closed sends SIGHUP.
     * Both end as a Ctrl+C does, so the files of the run are cleared from the temporary folder.
     */
    it.each(['SIGTERM', 'SIGHUP'] as const)(
        'cuts the run on %s, tells what it ran and exits as cancelled',
        async (signal) => {
            const fixture = await startCliFixture();
            const written: string[] = [];

            try {
                await fixture.file('orders/collection.yaml', 'name: Orders\norder: [wait]\n');
                await fixture.request('orders/wait', { name: 'Wait', url: '{{baseUrl}}/slow' });
                vi.resetModules();
                vi.spyOn(process.stdout, 'write').mockImplementation(keptWrite(written));
                vi.spyOn(process, 'exit').mockImplementation((code) => {
                    throw new Error(`exit ${String(code)}`);
                });
                process.argv = [ARGV[0] ?? 'node', 'mandor', 'run', 'Payments/Orders'];
                process.argv.push('--repo', fixture.root);

                const ran = import('../../src/mandor.js');

                // A program that ends before it sends tells its exit here, instead of waiting.
                await Promise.race([fixture.arrived('/slow'), ran]);

                expect(process.emit(signal)).toBe(true);
                await expect(ran).rejects.toThrow(`exit ${String(EXIT_CODE.cancelled)}`);
                expect(written.join('')).toContain('Wait');
                expect(process.listenerCount(signal)).toBe(0);
            } finally {
                await fixture.stop();
            }
        },
    );

    /** A name or a log of a collection someone else wrote reaches a terminal: none of its sequences runs. */
    it('prints no control character that the text of a run carries', async () => {
        const fixture = await startCliFixture();
        const written: string[] = [];

        try {
            await fixture.file('orders/collection.yaml', 'name: Orders\norder: [evil]\n');
            await fixture.request('orders/evil', {
                name: 'Evil\u001B]52;c;b3duZWQ=\u0007\r\u001B[2J✓ Fine',
                url: '{{baseUrl}}/echo',
            });
            vi.resetModules();
            vi.spyOn(process.stdout, 'write').mockImplementation(keptWrite(written));
            vi.spyOn(process, 'exit').mockImplementation((code) => {
                throw new Error(`exit ${String(code)}`);
            });
            process.argv = [ARGV[0] ?? 'node', 'mandor', 'run', 'Payments/Orders'];
            process.argv.push('--repo', fixture.root);

            await expect(import('../../src/mandor.js')).rejects.toThrow('exit 0');
            expect(written.join('')).toContain('Evil]52;c;b3duZWQ=[2J✓ Fine');
            expect(written.join('')).not.toMatch(/[^\t\n\x20-\x7E\xA0-\u{10FFFF}]/u);
        } finally {
            await fixture.stop();
        }
    });

    /**
     * Its streams are the last hand before a log others read. Loaded anew, so the program and the
     * test share the one list of secrets of the session.
     */
    it('never prints a secret of the session, whatever line spells it', async () => {
        const written: string[] = [];

        vi.resetModules();

        const { rememberSessionSecrets } = await import('@mandor/runner');

        rememberSessionSecrets(['workspaces']);
        vi.spyOn(process.stdout, 'write').mockImplementation(keptWrite(written));
        vi.spyOn(process, 'exit').mockImplementation((code) => {
            throw new Error(`exit ${String(code)}`);
        });
        process.argv = [ARGV[0] ?? 'node', 'mandor', '--help'];

        await expect(import('../../src/mandor.js')).rejects.toThrow('exit 0');
        expect(written.join('')).not.toContain('workspaces');
        expect(written.join('')).toContain('List the [redacted] of this machine');
    });
});
