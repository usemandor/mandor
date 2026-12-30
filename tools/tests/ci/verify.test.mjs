import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { runVerification } from '../../verify.mjs';

let root = '';

function step(name, code) {
    return { name, args: ['--input-type=module', '-e', code] };
}

function record(name) {
    return step(
        name,
        `import { appendFileSync } from 'node:fs'; appendFileSync('order', '${name}\\n');`,
    );
}

/** One stage of one lane: the blocks one after another. */
function inTurn(...steps) {
    return [[steps]];
}

/** A block that ends only once every file named is there, so it has to run beside what writes them. */
function meeting(name, mine, other) {
    return step(
        name,
        `import { existsSync, watch, writeFileSync } from 'node:fs';
         process.stdout.write('${name} one\\n');
         const watcher = watch('.', () => done());
         function done() {
             if (existsSync('${other}')) {
                 watcher.close();
                 process.stdout.write('${name} two\\n');
             }
         }
         writeFileSync('${mine}', '');
         done();`,
    );
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-verify-'));
});

afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('verification blocks with visible progress', () => {
    it('finishes each real child before starting the next and reports its duration', async () => {
        const lines = [];
        const status = await runVerification(inTurn(record('first'), record('second')), {
            cwd: root,
            log: (line) => lines.push(line),
        });

        expect(status).toBe(0);
        expect(existsSync(join(root, 'order'))).toBe(true);
        expect(readFileSync(join(root, 'order'), 'utf8')).toBe('first\nsecond\n');
        expect(lines).toEqual([
            '[verify] start first',
            expect.stringMatching(/^\[verify\] done first \(\d+\.\d+s\)$/u),
            '[verify] start second',
            expect.stringMatching(/^\[verify\] done second \(\d+\.\d+s\)$/u),
        ]);
    });

    it('runs the blocks behind one that fails, names each to fix and returns the first exit code', async () => {
        const lines = [];
        const status = await runVerification(
            inTurn(
                record('first'),
                step('broken', 'process.exit(7);'),
                record('behind'),
                step('worse', 'process.exit(3);'),
            ),
            { cwd: root, log: (line) => lines.push(line) },
        );

        expect(status).toBe(7);
        expect(readFileSync(join(root, 'order'), 'utf8')).toBe('first\nbehind\n');
        expect(lines).toContainEqual(
            expect.stringMatching(/^\[verify\] failed broken \(exit 7; \d+\.\d+s\)$/u),
        );
        expect(lines.at(-1)).toBe('[verify] to fix: broken, worse');
    });

    /** The child waits for the progress message itself, so the test never guesses how long it takes. */
    it('names a still-running quiet block until it finishes', async () => {
        const lines = [];
        const quiet = step(
            'quiet',
            `import { existsSync, watch } from 'node:fs';
             const watcher = watch('.', () => {
                 if (existsSync('release')) { watcher.close(); }
             });
             if (existsSync('release')) { watcher.close(); }`,
        );
        const status = await runVerification(inTurn(quiet), {
            cwd: root,
            heartbeatMs: 10,
            log: (line) => {
                lines.push(line);

                if (line.startsWith('[verify] running quiet')) {
                    writeFileSync(join(root, 'release'), 'released');
                }
            },
        });

        expect(status).toBe(0);
        expect(lines).toContainEqual(
            expect.stringMatching(/^\[verify\] running quiet \(\d+\.\d+s\)$/u),
        );
        expect(lines.at(-1)).toMatch(/^\[verify\] done quiet \(\d+\.\d+s\)$/u);
    });

    it('reports a child that could not start as a failed block', async () => {
        const lines = [];
        const status = await runVerification(inTurn(record('missing-directory')), {
            cwd: join(root, 'absent'),
            log: (line) => lines.push(line),
        });

        expect(status).toBe(1);
        expect(lines.join('\n')).toContain('[verify] failed missing-directory');
        expect(lines.join('\n')).toContain('ENOENT');
    });
});

describe('the lanes of a stage', () => {
    it('run beside each other and say each what they said whole', async () => {
        const said = [];
        const status = await runVerification(
            [[[meeting('left', 'a', 'b')], [meeting('right', 'b', 'a')]]],
            { cwd: root, log: () => undefined, write: (chunk) => said.push(chunk) },
        );

        expect(status).toBe(0);
        expect(said.toSorted()).toEqual(['left one\nleft two\n', 'right one\nright two\n']);
    });

    it('do not stop for one that fails, and the next stage runs after all of them', async () => {
        const lines = [];
        const status = await runVerification(
            [
                [[step('broken', 'process.exit(7);'), record('behind')], [record('beside')]],
                [[record('later')]],
            ],
            { cwd: root, log: (line) => lines.push(line) },
        );
        const order = readFileSync(join(root, 'order'), 'utf8').trim().split('\n');

        expect(status).toBe(7);
        expect(order.toSorted()).toEqual(['behind', 'beside', 'later']);
        expect(order.at(-1)).toBe('later');
        expect(lines.at(-1)).toBe('[verify] to fix: broken');
    });
});

describe('the table of a verification in the summary of the run', () => {
    it('lists each block that ran, how it ended and how long it took', async () => {
        const summary = join(root, 'summary.md');
        const status = await runVerification(
            inTurn(record('first'), step('broken', 'process.exit(7);'), record('behind')),
            { cwd: root, log: () => undefined, summaryFile: summary },
        );
        const table = readFileSync(summary, 'utf8');

        expect(status).toBe(7);
        expect(table).toContain('| Step | Result | Seconds |');
        expect(table).toMatch(/^\| first \| done \| \d+\.\d \|$/mu);
        expect(table).toMatch(/^\| broken \| failed \(exit 7\) \| \d+\.\d \|$/mu);
        expect(table).toMatch(/^\| behind \| done \| \d+\.\d \|$/mu);
    });

    it('adds to the summary a step already wrote, and never replaces it', async () => {
        const summary = join(root, 'summary.md');

        writeFileSync(summary, 'written before\n');
        await runVerification(inTurn(record('only')), {
            cwd: root,
            log: () => undefined,
            summaryFile: summary,
        });

        expect(readFileSync(summary, 'utf8')).toMatch(/^written before\n[\s\S]*\| only \| done /u);
    });

    /** Whether the machine has a summary is for the command to say: the function never reads it. */
    it('writes nothing of its own accord, summary of the environment or not', async () => {
        const summary = join(root, 'environment.md');

        vi.stubEnv('GITHUB_STEP_SUMMARY', summary);
        await runVerification(inTurn(record('only')), { cwd: root, log: () => undefined });

        expect(existsSync(summary)).toBe(false);
    });

    it('names a summary it cannot write and keeps the result of the verification', async () => {
        const lines = [];
        const status = await runVerification(inTurn(record('only')), {
            cwd: root,
            log: (line) => lines.push(line),
            summaryFile: join(root, 'absent', 'summary.md'),
        });

        expect(status).toBe(0);
        expect(lines.join('\n')).toContain('could not write the summary');
    });
});
