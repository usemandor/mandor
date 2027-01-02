import type { ConnectionTransport } from '@mandor/schema';
import { allByPart } from '@mandor/ui/testing';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TransportNote } from '../../../../../../src/renderer/features/connections/components/dialog/TransportNote.js';
import { AppProviders } from '../../../../support/app-providers.js';

function notes(transport: ConnectionTransport, section: string): number {
    render(<TransportNote section={section} transport={transport} />, { wrapper: AppProviders });

    return allByPart('transport-note').length;
}

describe('where a section reaches less than its rows suggest (TransportNote)', () => {
    it.each([
        ['mqtt', 'headers'],
        ['mqtt', 'params'],
        ['stomp', 'headers'],
        ['stomp', 'params'],
    ] as const)('says so of a %s connection in its %s', (transport, section) => {
        expect(notes(transport, section)).toBe(1);
    });

    it.each([
        ['mqtt', 'auth'],
        ['stomp', 'settings'],
        ['websocket', 'headers'],
        ['socketio', 'params'],
        ['graphql', 'headers'],
    ] as const)('says nothing of a %s connection in its %s', (transport, section) => {
        expect(notes(transport, section)).toBe(0);
    });
});
