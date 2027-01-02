import type { OpenedSocket } from '@mandor/runner';
import { beforeEach, describe, expect, it } from 'vitest';

import { closeEverySocket, closeSocket } from '../../../../src/main/ws/close-socket.js';

const SOCKET: OpenedSocket = {
    environmentId: null,
    place: { readSecret: () => Promise.resolve(null), repo: 'local', root: 'repo' },
    scripts: undefined,
    secretsOff: null,
    transport: 'websocket',
    workspaceId: 'payments',
};

let closed: string[];
let ended: string[];
let opened: Map<string, OpenedSocket>;
let opening: Map<string, AbortController>;
let closing: () => Promise<void>;

function deps() {
    return {
        events: { ended: (id: string) => void ended.push(id) },
        manager: {
            close: ({ connectionId }: { connectionId: string }) => {
                closed.push(connectionId);

                return closing();
            },
        },
        opened,
        opening,
    };
}

beforeEach(() => {
    closed = [];
    ended = [];
    opened = new Map([['live', SOCKET]]);
    opening = new Map();
    closing = () => Promise.resolve();
});

describe('closing one socket', () => {
    it('keeps the entry an open made while it closed', async () => {
        const renewed = { ...SOCKET };

        closing = () => {
            opened.set('live', renewed);

            return Promise.resolve();
        };

        await expect(closeSocket(deps(), { connectionId: 'live' })).resolves.toMatchObject({
            ok: true,
        });
        expect(opened.get('live')).toBe(renewed);
    });
});

describe('closing what a page left behind', () => {
    it('closes what is open and stops what is opening, each once', async () => {
        const dialling = new AbortController();

        opening.set('live', new AbortController());
        opening.set('dialling', dialling);
        closeEverySocket(deps());

        expect(closed).toEqual(['live', 'dialling']);
        expect(ended).toEqual(['live', 'dialling']);
        expect(dialling.signal.aborted).toBe(true);
        await expect.poll(() => opened.size).toBe(0);
    });

    it('closes the others when one refuses', () => {
        opened.set('other', SOCKET);
        closing = () => Promise.reject(new Error('refused'));
        closeEverySocket(deps());

        expect(closed).toEqual(['live', 'other']);
    });
});
