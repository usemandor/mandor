import { describe, expect, it, vi } from 'vitest';

import { dropOriginState } from '../src/origin/origin-scope.js';
import { holdPaths } from '../src/writes/kept-moves.js';
import { followWrite, onceOnDisk } from '../src/writes/once-on-disk.js';

const WORKSPACE = 'events';

/** A write that renames everything under `from` to `to`, as whoever fills the list says it. */
function moving(from: string, to: string) {
    return followWrite({
        workspaceId: WORKSPACE,
        holdsUp: (path) => path.startsWith(from),
        pathAfter: (path, taken) => (taken ? path.replace(from, to) : path),
    });
}

function ask(path: string, workspaceId = WORKSPACE) {
    const work = vi.fn((now: string) => Promise.resolve(now));

    return { asked: onceOnDisk(workspaceId, path, work), work };
}

describe('doing something to a path once main answered what touches it', () => {
    it('runs at once when nothing on its way touches it', () => {
        const answered = moving('a', 'b');

        expect(ask('other').work).toHaveBeenCalledExactlyOnceWith('other');
        expect(ask('a', 'another').work).toHaveBeenCalledExactlyOnceWith('a');
        answered(true);
    });

    it('waits for the answer and runs where the path ended up', async () => {
        const answered = moving('a', 'b');
        const { asked, work } = ask('a/one');

        expect(work).not.toHaveBeenCalled();
        answered(true);

        await expect(asked).resolves.toBe('b/one');
    });

    it('answers nothing, without running, when there is nothing there', async () => {
        const answered = followWrite({
            workspaceId: WORKSPACE,
            holdsUp: () => true,
            pathAfter: () => null,
        });
        const { asked, work } = ask('a');

        answered(false);

        await expect(asked).resolves.toBeNull();
        expect(work).not.toHaveBeenCalled();
    });

    it('follows a move answered before it was asked for, or while it waited', async () => {
        const moved = followWrite({
            workspaceId: WORKSPACE,
            holdsUp: () => false,
            pathAfter: (path) => path,
            move: {
                movedTo: (path) => path.replace('a', 'b'),
                isLeftAt: (path) => path === 'a',
            },
        });
        const answered = moving('a', 'a');
        const { asked } = ask('a');
        const release = holdPaths();

        moved(true);
        answered(true);

        await expect(asked).resolves.toBe('b');
        expect(ask('a').work).toHaveBeenCalledExactlyOnceWith('b');
        expect(ask('a', 'another').work).toHaveBeenCalledExactlyOnceWith('a');

        // Another thing is made where it was: what is asked for there is that one.
        followWrite({
            workspaceId: WORKSPACE,
            holdsUp: () => false,
            pathAfter: (path) => path,
            makes: 'a',
        })(true);

        expect(ask('a').work).toHaveBeenCalledExactlyOnceWith('a');
        release();
    });

    it('is held by nothing of the origin left behind', () => {
        moving('a', 'b');
        dropOriginState();

        expect(ask('a').work).toHaveBeenCalledExactlyOnceWith('a');
    });
});
