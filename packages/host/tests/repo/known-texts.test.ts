import { describe, expect, it } from 'vitest';

import {
    diskHolds,
    forgetTexts,
    rememberGone,
    rememberLeft,
    rememberText,
    windowText,
    windowTextsUnder,
} from '../../src/repo/known-texts.js';

describe('what the window believes a file says', () => {
    it('is unknown for a path nobody told the window about', () => {
        expect(windowText('/r1', 'a.yaml')).toBeUndefined();
    });

    it('keeps the last text, and `null` for a file the window thinks is not there', () => {
        rememberText('/r2', 'a.yaml', 'one\n');
        rememberText('/r2', 'a.yaml', 'two\n');
        rememberText('/r2', 'b.yaml', null);

        expect(windowText('/r2', 'a.yaml')).toBe('two\n');
        expect(windowText('/r2', 'b.yaml')).toBeNull();
    });

    it('gives back a long text whole, asked by its path or by its folder', () => {
        const long = 'name: Pagos y envíos\n'.repeat(5000);

        rememberText('/r10', 'dir/a.yaml', long);
        rememberText('/r10', 'dir/b.yaml', null);
        rememberText('/r10', 'other.yaml', 'short\n');

        expect(windowText('/r10', 'dir/a.yaml')).toBe(long);
        expect([...windowTextsUnder('/r10', ['dir'])]).toEqual([
            ['dir/a.yaml', long],
            ['dir/b.yaml', null],
        ]);
    });

    it('keeps one repo apart from another', () => {
        rememberText('/r3', 'a.yaml', 'three\n');

        expect(windowText('/r4', 'a.yaml')).toBeUndefined();
    });

    it('forgets every path of a repo and only of that one', () => {
        rememberText('/r5', 'a.yaml', 'five\n');
        rememberText('/r6', 'a.yaml', 'six\n');

        forgetTexts('/r5');

        expect(windowText('/r5', 'a.yaml')).toBeUndefined();
        expect(windowText('/r6', 'a.yaml')).toBe('six\n');
    });

    it('keeps the base of the window when main changes the disk by itself', () => {
        rememberText('/r7', 'a.yaml', 'read\n');
        rememberLeft('/r7', 'a.yaml', 'pulled\n');

        expect(windowText('/r7', 'a.yaml')).toBe('read\n');
        expect(diskHolds('/r7', 'a.yaml', 'pulled\n')).toBe(true);
        expect(diskHolds('/r7', 'a.yaml', 'read\n')).toBe(false);
    });

    it('takes a folder away from the disk with the files noted in it', () => {
        rememberText('/r8', 'dir/a.yaml', 'seven\n');
        rememberText('/r8', 'dir-other/b.yaml', 'eight\n');

        rememberGone('/r8', ['dir']);

        expect(diskHolds('/r8', 'dir', null)).toBe(true);
        expect(diskHolds('/r8', 'dir/a.yaml', null)).toBe(true);
        expect(diskHolds('/r8', 'dir-other/b.yaml', 'eight\n')).toBe(true);
        expect(windowText('/r8', 'dir/a.yaml')).toBe('seven\n');
    });

    it('notes a path gone even in a repo it never heard of', () => {
        rememberGone('/r9', ['a.yaml']);

        expect(diskHolds('/r9', 'a.yaml', null)).toBe(true);
        expect(diskHolds('/r9', 'a.yaml', 'a\n')).toBe(false);
        expect(windowText('/r9', 'a.yaml')).toBeUndefined();
    });
});
