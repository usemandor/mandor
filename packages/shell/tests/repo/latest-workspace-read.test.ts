import { afterEach, describe, expect, it } from 'vitest';

import {
    createLandedRead,
    createLatestWorkspaceRead,
} from '../../src/repo/latest-workspace-read.js';
import { shellStore } from '../../src/shell-store.js';
import { otherWorkspaceIsOpen } from '../../src/workspace/other-workspace-is-open.js';

afterEach(() => {
    shellStore.getState().reset();
});

describe('createLatestWorkspaceRead', () => {
    /** A write of the workspace left behind reads it again, after the open one was asked for. */
    it('lets a late read of another workspace neither answer nor end the turn of the open one', () => {
        const ask = createLatestWorkspaceRead();

        shellStore.setState({ activeWorkspaceId: 'opened' });

        const opened = ask('opened');
        const left = ask('left');

        expect(opened()).toBe(true);
        expect(left()).toBe(false);
    });

    it('keeps only the read asked last of one workspace', () => {
        const ask = createLatestWorkspaceRead();
        const first = ask('opened');
        const second = ask('opened');

        expect(first()).toBe(false);
        expect(second()).toBe(true);
    });

    it('answers the workspace asked for last while none is open', () => {
        const ask = createLatestWorkspaceRead();
        const left = ask('left');
        const opened = ask('opened');

        expect(left()).toBe(false);
        expect(opened()).toBe(true);
    });

    it('takes a window with no workspace open for none that stands in the way', () => {
        expect(otherWorkspaceIsOpen('events')).toBe(false);
    });
});

describe('createLandedRead', () => {
    function held() {
        const answers: ((rows: string) => void)[] = [];

        return {
            read: () => {
                const { promise, resolve } = Promise.withResolvers<string>();

                answers.push(resolve);

                return promise;
            },
            answer: (at: number, rows: string) => answers[at]?.(rows),
        };
    }

    it('keeps whoever asked first waiting until what overtook it is on screen', async () => {
        const readLanded = createLandedRead();
        const landed: string[] = [];
        const main = held();
        const seen: string[][] = [];
        const first = readLanded('opened', main.read, (rows) => landed.push(rows)).then(() => {
            seen.push([...landed]);
        });
        const second = readLanded('opened', main.read, (rows) => landed.push(rows));

        main.answer(0, 'old');
        await Promise.resolve();
        expect(seen).toEqual([]);

        main.answer(1, 'new');
        await Promise.all([first, second]);

        expect(landed).toEqual(['new']);
        expect(seen).toEqual([['new']]);
    });

    it('lands nothing of a workspace the window has left', async () => {
        const readLanded = createLandedRead();
        const landed: string[] = [];

        shellStore.setState({ activeWorkspaceId: 'other' });

        await expect(
            readLanded(
                'opened',
                () => Promise.resolve('rows'),
                (rows) => landed.push(rows),
            ),
        ).resolves.toBe('rows');
        expect(landed).toEqual([]);
    });
});
