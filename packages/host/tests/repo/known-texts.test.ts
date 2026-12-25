import { describe, expect, it } from 'vitest';

import {
    diskText,
    forgetTexts,
    rememberGone,
    rememberLeft,
    rememberSeen,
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
        expect(diskText('/r7', 'a.yaml')).toBe('pulled\n');
    });

    it('takes a folder away from the disk with the files noted in it', () => {
        rememberText('/r8', 'dir/a.yaml', 'seven\n');
        rememberText('/r8', 'dir-other/b.yaml', 'eight\n');

        rememberGone('/r8', ['dir']);

        expect(diskText('/r8', 'dir')).toBeNull();
        expect(diskText('/r8', 'dir/a.yaml')).toBeNull();
        expect(diskText('/r8', 'dir-other/b.yaml')).toBe('eight\n');
        expect(windowText('/r8', 'dir/a.yaml')).toBe('seven\n');
    });

    it('notes a path gone even in a repo it never heard of', () => {
        rememberGone('/r9', ['a.yaml']);

        expect(diskText('/r9', 'a.yaml')).toBeNull();
        expect(windowText('/r9', 'a.yaml')).toBeUndefined();
    });

    it('gives the window the disk of a change it asked for, except what it had not read', () => {
        rememberText('/r10', 'dir/a.yaml', 'a\n');
        rememberText('/r10', 'dir/b.yaml', 'b\n');
        rememberLeft('/r10', 'dir/a.yaml', 'a2\n');
        rememberLeft('/r10', 'dir/b.yaml', 'b2\n');
        rememberLeft('/r10', 'apart.yaml', 'apart\n');

        rememberSeen('/r10', ['dir'], new Set(['dir/b.yaml']));

        expect(windowTextsUnder('/r10', ['dir'])).toEqual([
            ['dir/a.yaml', 'a2\n'],
            ['dir/b.yaml', 'b\n'],
        ]);
        expect(windowText('/r10', 'apart.yaml')).toBeUndefined();
    });
});
