import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { verificationStages } from '../../verify.mjs';

const run = promisify(execFile);
const VERIFY = fileURLToPath(new URL('../../verify.mjs', import.meta.url));

let root = '';

/** The names of the blocks of each lane of each stage of a scope. */
function namesOf(scope) {
    return verificationStages(scope, 'npm-cli.js').map((stage) =>
        stage.map((lane) => lane.map((each) => each.name)),
    );
}

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-verify-scopes-'));
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('the two complete halves of verification', () => {
    /** A CLI path with spaces stays one argument, without invoking the Windows shell shim. */
    it.each(['direct', 'linked'])(
        'runs the %s CLI through the npm executable supplied by its caller',
        async (mode) => {
            const npm = join(root, 'npm cli.mjs');
            const linked = join(root, 'linked tools');
            const entry = mode === 'linked' ? join(linked, 'verify.mjs') : VERIFY;
            // Windows resolves environment keys without case; an inherited uppercase key wins.
            const inherited = Object.fromEntries(
                Object.entries(process.env).filter(
                    ([key]) => !['npm_execpath', 'github_step_summary'].includes(key.toLowerCase()),
                ),
            );

            if (mode === 'linked') {
                await symlink(dirname(VERIFY), linked, 'junction');
            }

            writeFileSync(
                npm,
                `import { appendFileSync } from 'node:fs';
             appendFileSync('commands', process.argv.slice(2).join(':') + '\\n');`,
            );

            const summary = join(root, 'summary.md');
            const { stdout } = await run(process.execPath, [entry, 'tests-build'], {
                cwd: root,
                env: { ...inherited, npm_execpath: npm, GITHUB_STEP_SUMMARY: summary },
            });

            expect(existsSync(join(root, 'commands'))).toBe(true);
            expect(readFileSync(join(root, 'commands'), 'utf8')).toBe(
                'run:test:unit\nrun:test:coverage\nrun:build\n',
            );
            expect(stdout).toContain('[verify] start test:unit');
            expect(stdout).toMatch(/\[verify\] done build \(\d+\.\d+s\)/u);
            // The summary of the step is the one the environment names, and it lists both blocks.
            expect(readFileSync(summary, 'utf8')).toMatch(
                /\| test:unit \| done \|[\s\S]*\| build \| done \|/u,
            );
        },
    );

    it('partitions the whole gate at the typecheck boundary', () => {
        const npm = join(root, 'npm cli.mjs');
        const [checks] = verificationStages('checks', npm);
        const testsBuild = verificationStages('tests-build', npm);

        expect([checks, ...testsBuild]).toEqual(verificationStages('all', npm));
        // The hosted runs make the build apart from the tests, and `tests-build` is the two in a row.
        expect([...verificationStages('tests', npm), ...verificationStages('build', npm)]).toEqual(
            testsBuild,
        );
        expect(namesOf('tests')).toEqual([[['test:unit', 'test:coverage']]]);
        expect(namesOf('build')).toEqual([[['build']]]);
        expect(checks.flat().every((each) => each.args[0] === npm)).toBe(true);
        expect(checks.flat().find((each) => each.name === 'tokens')?.args).toEqual([
            npm,
            'run',
            'tokens',
            '--',
            '--check',
        ]);
    });

    /** The lint takes longer than the rest together; beside it, the others cost the run nothing. */
    it('checks the lint in a lane of its own, beside every other check', () => {
        expect(namesOf('checks')).toEqual([
            [
                ['lint'],
                [
                    'format:check',
                    'tokens',
                    'icons',
                    'i18n',
                    'design',
                    'guards',
                    'plans',
                    'depcruise',
                    'unused',
                    'duplicates',
                    'typecheck',
                ],
            ],
        ]);
    });

    it('rejects an unknown scope before returning any runnable block', () => {
        expect(() => verificationStages('unknown', 'npm-cli.js')).toThrow(
            'Unknown verify scope: unknown',
        );
    });
});
