import type { ActivityRecord } from '@mandor/ipc';
import { describe, expect, it } from 'vitest';

import type { ActivityEntry } from '../../../../../src/renderer/activity/activity-entry.js';
import { activityExportRecords } from '../../../../../src/renderer/features/connections/lib/activity-export-records.js';

function frame(record: ActivityRecord): ActivityEntry {
    return {
        at: record.at,
        bytes: 9,
        detail: { ...record, environmentId: 'local', namedInRow: true },
        id: 'a',
        kind: 'connection-message',
    };
}

/** What the payload alone does not say: a reader of the file has nowhere else to find it. */
const FRAMES: Record<string, ActivityRecord> = {
    'a text': { at: 5, data: 'hola', direction: 'in' },
    bytes: { at: 5, binary: true, data: 'AP8=', direction: 'in', event: 'planta/foto' },
    'a server-sent event': { at: 5, data: '{}', direction: 'in', event: 'aviso', eventId: '7' },
    'a message of a broker': {
        at: 5,
        data: '{"t":21}',
        direction: 'in',
        event: 'planta/1',
        properties: { contentType: 'application/json', headers: [['origen', 'sensor']] },
    },
    'the end of a call': {
        at: 5,
        data: '',
        direction: 'in',
        grpc: {
            callId: 'c1',
            frame: 'end',
            method: 'shop.Orders/Watch',
            status: { code: 5, name: 'NOT_FOUND', message: 'no order', source: 'server' },
        },
    },
};

describe('the records a timeline exports as', () => {
    it.each(Object.entries(FRAMES))('writes %s whole, as the recording does', (_name, record) => {
        expect(activityExportRecords([frame(record)])).toEqual([record]);
    });

    it('says the kind of an entry no frame made, and no direction', () => {
        const entries: ActivityEntry[] = [
            {
                at: 7,
                bytes: 0,
                detail: { at: 7, code: 'ws-open-failed', message: 'getaddrinfo ENOTFOUND api' },
                id: 'b',
                kind: 'connection-fault',
            },
            {
                at: 8,
                bytes: 0,
                detail: { status: 'connected', resumedAfter: '41' },
                id: 'c',
                kind: 'connection-status',
            },
        ];

        expect(activityExportRecords(entries)).toEqual([
            {
                kind: 'connection-fault',
                at: 7,
                code: 'ws-open-failed',
                message: 'getaddrinfo ENOTFOUND api',
            },
            { kind: 'connection-status', at: 8, status: 'connected', resumedAfter: '41' },
        ]);
    });
});
