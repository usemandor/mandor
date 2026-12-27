import { afterEach, describe, expect, it } from 'vitest';

import { createLatestWorkspaceRead } from '../../src/repo/latest-workspace-read.js';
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
