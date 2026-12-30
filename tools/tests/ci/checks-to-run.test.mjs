import { describe, expect, it } from 'vitest';

import { checksToRun, outputLines } from '../../ci/changed-scope.mjs';
import { SYSTEM_E2E } from '../../ci/reused-checks.mjs';

const { windows: WINDOWS, macos: MACOS } = SYSTEM_E2E;

describe('what a pull request runs once its earlier proof is read (checksToRun)', () => {
    const FULL = { e2e: true, macos: true };

    it('runs every check with nothing to reuse', () => {
        expect(checksToRun(FULL, new Set(), [])).toEqual({
            full: false,
            e2e: true,
            'verify-windows': true,
            'e2e-windows': true,
            'e2e-macos': true,
        });
    });

    it('leaves out what was proven, and runs what failed', () => {
        const reused = new Set(['verify (windows-latest)', WINDOWS]);

        expect(checksToRun(FULL, reused, [])).toEqual({
            full: false,
            e2e: true,
            'verify-windows': false,
            'e2e-windows': false,
            'e2e-macos': true,
        });
    });

    /** A label is a request to run: it is not satisfied by an earlier run. */
    it('runs the windows of macOS when the label asks for them, proven or not', () => {
        const reused = new Set([MACOS]);

        expect(checksToRun(FULL, reused, ['e2e:macos'])['e2e-macos']).toBe(true);
        expect(checksToRun(FULL, reused, [])['e2e-macos']).toBe(false);
    });

    /** Linux is where a failure costs the least, so it repeats whatever the scope reaches. */
    it('runs Linux whole whatever was proven on the other systems', () => {
        const everything = new Set(['verify (windows-latest)', WINDOWS, MACOS]);
        const checks = checksToRun(FULL, everything, []);

        expect(checks.e2e).toBe(true);
        expect(checks['e2e-windows']).toBe(false);
        expect(checks['e2e-macos']).toBe(false);
    });

    /**
     * The label asks a pull request for what the queue will run. It adds no check of its own: the
     * windows still open only where the files reach them, and the label of macOS keeps its meaning.
     */
    it('tells the workflow a pull request asked for what the queue runs, and only by the label', () => {
        const scope = { e2e: false, macos: false };

        expect(checksToRun(scope, new Set(), ['ci:full'])).toMatchObject({
            full: true,
            e2e: false,
            'e2e-windows': false,
            'e2e-macos': false,
        });
        expect(checksToRun(scope, new Set(), ['e2e:macos']).full).toBe(false);
        expect(checksToRun(scope, new Set(), ['ci:fullest', 'full']).full).toBe(false);
    });

    it('opens no window a change of prose does not reach, with nothing reused', () => {
        expect(checksToRun({ e2e: false, macos: false }, new Set(), [])).toEqual({
            full: false,
            e2e: false,
            'verify-windows': true,
            'e2e-windows': false,
            'e2e-macos': false,
        });
    });
});

/** `GITHUB_OUTPUT` takes a name and a value on one line. */
describe('what the job writes for the ones that wait on it (outputLines)', () => {
    it('writes each flag as true or false on a line of its own', () => {
        expect(outputLines({ full: false, 'e2e-macos': true })).toBe(
            'full=false\ne2e-macos=true\n',
        );
    });
});
