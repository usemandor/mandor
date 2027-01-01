import type { WsGrpcFrame } from '@mandor/ipc';
import { byPart } from '@mandor/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ConnectionMessageRow } from '../../../src/renderer/activity/components/row/ConnectionMessageRow.js';
import { cutShortWordOf } from '../../../src/renderer/activity/components/row/cut-short-word.js';
import { CutShortRow } from '../../../src/renderer/activity/components/row/CutShortRow.js';
import { isCallFailed, isCallNote } from '../../../src/renderer/activity/lib/call-words.js';
import { AppProviders } from '../support/app-providers.js';
import { messageEntryOf } from '../support/activity-entries.js';

afterEach(cleanup);

function grpc(frame: WsGrpcFrame['frame'], status?: WsGrpcFrame['status']): WsGrpcFrame {
    return {
        frame,
        callId: 'c1',
        method: 'shop.Orders/Talk',
        ...(status === undefined ? {} : { status }),
    };
}

function draw(entry: ReturnType<typeof messageEntryOf>): void {
    render(
        <AppProviders>
            <ConnectionMessageRow entry={entry} />
        </AppProviders>,
    );
}

describe('the rows of a gRPC call', () => {
    it('says how a call ended, with its code, who set it and what it said', () => {
        const status = {
            code: 5,
            name: 'NOT_FOUND',
            message: 'no such order',
            source: 'server' as const,
        };

        draw(messageEntryOf({ data: '', direction: 'in', grpc: grpc('end', status) }));

        const row = byPart('activity-row');

        expect(row).toHaveTextContent('Call ended');
        expect(row).toHaveTextContent('NOT_FOUND (5)');
        expect(row).toHaveTextContent('Set by the server');
        expect(row).toHaveTextContent('no such order');
        expect(screen.getByRole('img', { name: /Orders\/Talk/ })).toBeVisible();
    });

    /** A line is cut at its end: how the call ended comes before the method and who set it. */
    it('says the status and what the server said before the method', () => {
        const status = {
            code: 5,
            name: 'NOT_FOUND',
            message: 'no such order',
            source: 'server' as const,
        };

        draw(messageEntryOf({ data: '', direction: 'in', grpc: grpc('end', status) }));

        expect(byPart('activity-preview')).toHaveTextContent(
            /^Call ended · NOT_FOUND \(5\) · no such order · .*Orders\/Talk · Set by the server$/,
        );
    });

    it('names no side for a call that was lost', () => {
        const status = {
            code: 14,
            name: 'UNAVAILABLE',
            message: 'read ECONNRESET',
            source: 'client' as const,
        };

        draw(messageEntryOf({ data: '', direction: 'in', grpc: grpc('lost', status) }));

        const row = byPart('activity-row');

        expect(row).toHaveTextContent(/UNAVAILABLE \(14\) · read ECONNRESET · .*Orders\/Talk/);
        expect(row).not.toHaveTextContent('Set by');
        expect(row).not.toHaveTextContent('Set on this side');
    });

    it('keeps a message of a call as a message', () => {
        const entry = messageEntryOf({ data: '{"id":7}', direction: 'in', grpc: grpc('message') });

        const record = { at: 1, data: '{}', direction: 'in' as const };

        expect(isCallNote({ ...record, grpc: grpc('message') })).toBe(false);
        expect(isCallNote({ ...record, grpc: grpc('end') })).toBe(true);

        draw(entry);

        expect(byPart('activity-row')).toHaveTextContent('{"id":7}');
    });

    it('says a message of a call could not be read', () => {
        draw(
            messageEntryOf({
                data: 'AAE=',
                direction: 'in',
                grpc: grpc('unreadable'),
                reason: 'invalid wire type',
            }),
        );

        expect(
            screen.getByRole('img', { name: 'Message not readable · invalid wire type' }),
        ).toBeVisible();
    });

    it('says a message never left because its call ended first', () => {
        render(
            <AppProviders>
                <CutShortRow
                    entry={messageEntryOf({
                        data: '{}',
                        direction: 'out',
                        grpc: grpc('message'),
                        unsent: true,
                    })}
                />
            </AppProviders>,
        );

        expect(byPart('activity-row')).toHaveTextContent('Not sent: the call ended first');
        expect(cutShortWordOf({ at: 1, data: '', direction: 'out', unsent: true })).toBe(
            'notSentCut',
        );
    });

    it('counts as failed a lost call and a status nobody on this side asked for', () => {
        const ended = (code: number, source: 'client' | 'server') =>
            isCallFailed(grpc('end', { code, name: 'X', message: '', source }));

        expect(isCallFailed(grpc('lost'))).toBe(true);
        expect(ended(14, 'server')).toBe(true);
        expect(ended(0, 'server')).toBe(false);
        expect(ended(1, 'client')).toBe(false);
        expect(ended(4, 'client')).toBe(true);
    });
});
