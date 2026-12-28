import { describe, expect, it, vi } from 'vitest';

import { followingMoves } from '../src/writes/kept-moves.js';
import { followWrite, onceOnDisk } from '../src/writes/once-on-disk.js';
import { createPendingWrites } from '../src/writes/pending-writes.js';

const WORKSPACE = 'events';

function landed(from: string, to: string): void {
    followWrite({
        workspaceId: WORKSPACE,
        holdsUp: () => false,
        pathAfter: (path) => path,
        move: {
            movedTo: (path) => (path === from ? to : path),
            isLeftAt: (path) => path === from,
        },
    })(true);
}

function asked(path: string): string | undefined {
    const work = vi.fn((now: string) => Promise.resolve(now));

    void onceOnDisk(WORKSPACE, path, work);

    return work.mock.lastCall?.[0];
}

describe('the moves kept for whoever was asked before them', () => {
    it('are none once a thousand have landed and nothing waits', () => {
        const paths = Array.from({ length: 1000 }, (_, at) => `a${String(at)}`);

        for (const path of paths) {
            landed(path, `moved-${path}`);
        }

        expect(paths.map((path) => asked(path))).toEqual(paths);
    });

    it('are kept for whoever was asked before them, until it is done', async () => {
        const turn = Promise.withResolvers<undefined>();
        const held = followingMoves(() => turn.promise);

        landed('a', 'b');
        expect(asked('a')).toBe('b');

        turn.resolve(undefined);
        await held;
        expect(asked('a')).toBe('a');
    });

    it('lead what was typed before them and is written after', async () => {
        const written: (string | undefined)[] = [];
        const pending = createPendingWrites<string, string>((key) => {
            written.push(asked(key));

            return Promise.resolve();
        });

        pending.schedule('a', 'typed');
        landed('a', 'b');
        pending.schedule('a', 'typed again');
        await pending.flush('a');

        expect(written).toEqual(['b']);
        expect(asked('a')).toBe('a');
    });
});
