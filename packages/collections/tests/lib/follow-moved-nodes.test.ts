import { ROOT_GROUP_ID } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { registerResourceMove, selectOpenResources, shellStore } from '@mandor/shell';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { followMovedNodes } from '../../src/lib/follow-moved-nodes.js';

const ITEM = 'mandor://local-apis/events/item';

function item(path: string): CollectionNode {
    return { kind: 'item', itemKind: 'message', name: path, path, tags: [] };
}

function folder(path: string, children: CollectionNode[]): CollectionNode {
    return { kind: 'folder', children, name: path, path };
}

function collection(path: string, children: CollectionNode[]): CollectionNode {
    return { kind: 'collection', children, name: path, path };
}

function open(...paths: string[]): void {
    for (const path of paths) {
        shellStore
            .getState()
            .openTab(ROOT_GROUP_ID, { id: path, kind: 'item', resource: `${ITEM}/${path}` });
    }
}

function opened(): string[] {
    return selectOpenResources(shellStore.getState()).map((each) => each.replace(`${ITEM}/`, ''));
}

beforeEach(() => {
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local APIs', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'events' });
});

afterEach(() => {
    shellStore.getState().reset();
});

describe('what somebody else moved while it was open (followMovedNodes)', () => {
    it('takes the tab of an item to where it now is, and says so to who filed under it', () => {
        const heard = vi.fn<(from: string, to: string) => void>();
        const stop = registerResourceMove(heard);

        open('a/one', 'a/two');
        followMovedNodes(
            'events',
            [collection('a', [item('a/one'), item('a/two')])],
            [collection('a', [item('a/two'), folder('a/in', [item('a/in/one')])])],
        );
        stop();

        expect(opened()).toEqual(['a/in/one', 'a/two']);
        expect(heard).toHaveBeenCalledWith(`${ITEM}/a/one`, `${ITEM}/a/in/one`);
    });

    it('takes everything a folder holds when the folder is what moved', () => {
        open('a/in/one');
        followMovedNodes(
            'events',
            [collection('a', [folder('a/in', [item('a/in/one')])]), collection('b', [])],
            [collection('a', []), collection('b', [folder('b/in', [item('b/in/one')])])],
        );

        expect(opened()).toEqual(['b/in/one']);
    });

    it('leaves alone what was deleted, what was copied and what came twice', () => {
        const before = [collection('a', [item('a/one'), item('a/two')])];

        open('a/one', 'a/two');
        followMovedNodes('events', before, [
            collection('a', [item('a/two')]),
            collection('b', [item('b/one'), item('b/two')]),
            collection('c', [item('c/one')]),
        ]);
        followMovedNodes('events', before, []);

        expect(opened()).toEqual(['a/one', 'a/two']);
    });

    it('does not take a folder for an item of the same name', () => {
        open('a/one');
        followMovedNodes(
            'events',
            [collection('a', [item('a/one')])],
            [collection('a', [folder('a/one', [])]), collection('b', [folder('b/one', [])])],
        );

        expect(opened()).toEqual(['a/one']);
    });
});
