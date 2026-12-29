import { readdirSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { partNamed, partsOf, SECONDS, secondsOf } from '../../workspace/e2e-parts.mjs';

const APPS = ['async', 'sync'];

/** The spec files of an app, as the config of Playwright lists them. */
function specsOf(app) {
    return readdirSync(new URL(`../../../apps/${app}/tests/e2e/`, import.meta.url)).filter((name) =>
        name.endsWith('.spec.ts'),
    );
}

describe('the spec files an app runs, dealt between its machines', () => {
    it('gives the heaviest files each to the machine that has the least so far', () => {
        const files = ['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'd.spec.ts', 'e.spec.ts'];
        const seconds = { 'a.spec.ts': 100, 'b.spec.ts': 60, 'c.spec.ts': 50, 'd.spec.ts': 30 };

        expect(partsOf(files, seconds, 2)).toEqual([
            ['a.spec.ts', 'd.spec.ts'],
            ['b.spec.ts', 'c.spec.ts', 'e.spec.ts'],
        ]);
    });

    it('deals the same way whatever order the files are listed in', () => {
        const files = ['x.spec.ts', 'y.spec.ts', 'z.spec.ts', 'w.spec.ts'];

        expect(partsOf([...files].reverse(), { 'z.spec.ts': 40 }, 2)).toEqual(
            partsOf(files, { 'z.spec.ts': 40 }, 2),
        );
    });

    it('keeps a file nobody timed at the seconds of an ordinary one', () => {
        expect(partsOf(['a.spec.ts', 'b.spec.ts', 'c.spec.ts'], {}, 3)).toEqual([
            ['a.spec.ts'],
            ['b.spec.ts'],
            ['c.spec.ts'],
        ]);
    });

    it('is one part with every file when there is one machine, and empty ones when files run out', () => {
        expect(partsOf(['a.spec.ts', 'b.spec.ts'], {}, 1)).toEqual([['a.spec.ts', 'b.spec.ts']]);
        expect(partsOf(['a.spec.ts'], {}, 2)).toEqual([['a.spec.ts'], []]);
    });

    it.each([0, -1, 1.5, Number.NaN])('refuses to deal between %s machines', (total) => {
        expect(() => partsOf(['a.spec.ts'], {}, total)).toThrow(RangeError);
    });

    it('reads the part a machine runs', () => {
        expect(partNamed('2/3')).toEqual({ current: 2, total: 3 });
        expect(partNamed('1/1')).toEqual({ current: 1, total: 1 });
    });

    it.each(['', '1', '0/2', '3/2', '1/2/3', 'a/b', '1.5/2'])('refuses %j as a part', (part) => {
        expect(() => partNamed(part)).toThrow(RangeError);
    });

    describe.each(APPS)('the specs of %s', (app) => {
        it.each(['libre', 'medida'])(
            'are timed in the %s table only for files that exist',
            (cases) => {
                expect(specsOf(app)).toEqual(
                    expect.arrayContaining(Object.keys(SECONDS[app][cases])),
                );
            },
        );

        it('weigh in a whole run what their two groups weigh together', () => {
            const total = (cases) =>
                Object.values(secondsOf(app, cases)).reduce((sum, seconds) => sum + seconds, 0);

            expect(total('todos')).toBe(total('libre') + total('medida'));
            expect(secondsOf(app, 'sistema')).toEqual(secondsOf(app, 'todos'));
        });
    });
});
