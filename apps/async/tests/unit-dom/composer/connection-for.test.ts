import type { GridLeaf } from '@mandor/ipc';
import type { ConnectionTransport } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import {
    connectionFor,
    connectionsFor,
    type ConnectionForInput,
} from '../../../src/renderer/composer/connection-for.js';

const RESOURCE = 'mandor://local/events/item/operation/tick';

/** A group of connection tabs by id; `item` is the tab of the item itself. */
function group(id: string, tabs: readonly string[], activeTab = tabs[0] ?? null): GridLeaf {
    return {
        activeTab,
        id,
        kind: 'leaf',
        tabs: tabs.map((tab) =>
            tab === 'item'
                ? { id: tab, kind: 'item', resource: RESOURCE }
                : { id: tab, kind: 'connection', resource: `mandor://local/connection/${tab}` },
        ),
    };
}

type Dialed = Record<string, { live?: boolean; transport?: ConnectionTransport }>;

/** Every id is a GraphQL connection, shut, unless it says otherwise. */
function targets(dialed: Dialed, ids: readonly string[]): ConnectionForInput['targets'] {
    return ids.map((id) => ({
        environmentId: null,
        id,
        live: dialed[id]?.live ?? false,
        name: id,
        transport: dialed[id]?.transport ?? 'graphql',
        url: '',
    }));
}

type Window = {
    dialed?: Dialed;
    groups: GridLeaf[];
    mounted?: string;
    recent?: Record<string, readonly string[]>;
};

function chosen({ dialed = {}, groups, mounted, recent = {} }: Window): string | undefined {
    const ids = groups.flatMap((each) => each.tabs.map((tab) => tab.id));

    return connectionFor({
        activeGroupId: 'left',
        groups,
        held: (id) => (id === mounted ? RESOURCE : null),
        kind: 'operation',
        recent,
        resource: RESOURCE,
        targets: targets(
            dialed,
            ids.filter((id) => id !== 'item'),
        ),
    });
}

const SOCKET = { ws: { transport: 'websocket' as const } };

describe('the connection that takes what is opened from the collection', () => {
    it('is the one in front when it can send it, over every other', () => {
        const groups = [group('left', ['front', 'item']), group('right', ['held'])];

        expect(chosen({ dialed: { held: { live: true } }, groups, mounted: 'held' })).toBe('front');
    });

    it('is none when the item already has a tab of its own', () => {
        const groups = [group('left', ['ws', 'item']), group('right', ['other'])];

        expect(chosen({ dialed: SOCKET, groups, mounted: 'other' })).toBeUndefined();
    });

    it('is another one open in any group when the one in front cannot send it', () => {
        const groups = [group('left', ['ws']), group('right', ['other'])];

        expect(chosen({ dialed: SOCKET, groups })).toBe('other');
    });

    it('prefers the one that already has it mounted over a visible and live one', () => {
        const groups = [group('left', ['ws', 'held']), group('right', ['seen'])];

        expect(
            chosen({ dialed: { ...SOCKET, seen: { live: true } }, groups, mounted: 'held' }),
        ).toBe('held');
    });

    it('then prefers one visible in another group over a live hidden one', () => {
        const groups = [group('left', ['ws', 'live']), group('right', ['seen'])];

        expect(chosen({ dialed: { ...SOCKET, live: { live: true } }, groups })).toBe('seen');
    });

    it('then prefers a live one over the latest used', () => {
        const groups = [group('left', ['ws', 'used', 'live'])];

        expect(
            chosen({
                dialed: { ...SOCKET, live: { live: true } },
                groups,
                recent: { left: ['ws', 'used', 'live'] },
            }),
        ).toBe('live');
    });

    it('and among equals takes the latest used', () => {
        const groups = [group('left', ['ws', 'old', 'late'])];

        expect(chosen({ dialed: SOCKET, groups, recent: { left: ['ws', 'late', 'old'] } })).toBe(
            'late',
        );
    });

    it('is none when no open connection can send it', () => {
        expect(chosen({ dialed: SOCKET, groups: [group('left', ['ws'])] })).toBeUndefined();
        expect(chosen({ groups: [group('left', [])] })).toBeUndefined();
    });

    it('takes a tab that is no connection of the workspace for none', () => {
        const input = {
            activeGroupId: 'left',
            groups: [group('left', ['gone'])],
            held: () => null,
            kind: 'operation' as const,
            recent: {},
            resource: RESOURCE,
            targets: [],
        };

        expect(connectionFor(input)).toBeUndefined();
    });
});

describe('every connection that can take what is opened', () => {
    function listed(groups: GridLeaf[], ids: readonly string[], dialed: Dialed = {}): string[] {
        return connectionsFor({
            activeGroupId: 'left',
            groups,
            held: (id) => (id === 'held' ? RESOURCE : null),
            kind: 'operation',
            recent: { left: ['old', 'late'] },
            resource: RESOURCE,
            targets: targets(dialed, ids),
        });
    }

    it('lists those with a tab first, in the order one is chosen by, then the rest', () => {
        const groups = [group('left', ['item', 'old', 'late']), group('right', ['held'])];

        expect(listed(groups, ['alone', 'old', 'late', 'held', 'spare'])).toEqual([
            'held',
            'old',
            'late',
            'alone',
            'spare',
        ]);
    });

    it('puts the one in front before every other', () => {
        const groups = [group('left', ['front']), group('right', ['held'])];

        expect(listed(groups, ['held', 'front'])).toEqual(['front', 'held']);
    });

    it('leaves out the ones whose transport cannot send it', () => {
        expect(listed([group('left', ['ws'])], ['ws', 'graph'], SOCKET)).toEqual(['graph']);
    });
});
