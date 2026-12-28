import type { Connection } from '@mandor/schema';
import { describe, expect, it, vi } from 'vitest';

import { sendComposerMessage } from '../../../../src/renderer/features/connections/lib/send-composer-message.js';

const sent = vi.fn<(request: unknown) => Promise<void>>(() => Promise.resolve());

vi.mock('../../../../src/renderer/features/connections/lib/send-message.js', () => ({
    sendMessage: (request: unknown) => sent(request),
}));

const CHAT: Connection = {
    id: 'chat',
    name: 'Chat',
    environmentId: 'env-1',
    transport: 'socketio',
    url: 'http://127.0.0.1:1',
    headers: [],
};

const INPUT = {
    connection: CHAT,
    connectionId: 'chat',
    data: '{ "id": 1 }',
    event: 'chat:message',
    eventName: 'Saludo',
    itemPath: null,
    scope: { workspaceId: 'events' },
} as const;

describe('what a send says of the payload it carries', () => {
    /** A transport of typed arguments sends the value a JSON payload spells, not its text. */
    it('marks a payload written as JSON, and none written as anything else', () => {
        sendComposerMessage({ ...INPUT, payloadType: 'json' });
        sendComposerMessage({ ...INPUT, payloadType: 'text' });
        sendComposerMessage({ ...INPUT, payloadType: 'binary' });

        expect(sent).toHaveBeenNthCalledWith(1, expect.objectContaining({ asJson: true }));
        expect(sent.mock.calls[1]?.[0]).not.toHaveProperty('asJson');
        expect(sent.mock.calls[2]?.[0]).not.toHaveProperty('asJson');
    });

    /** Naming how the bytes are written is what makes the frame a binary one. */
    it('names how a binary payload is written, text when nothing says', () => {
        sent.mockClear();
        sendComposerMessage({ ...INPUT, payloadType: 'binary' });
        sendComposerMessage({ ...INPUT, payloadType: 'binary', binaryEncoding: 'base64' });
        sendComposerMessage({ ...INPUT, payloadType: 'text', binaryEncoding: 'base64' });

        expect(sent).toHaveBeenNthCalledWith(1, expect.objectContaining({ binary: 'text' }));
        expect(sent).toHaveBeenNthCalledWith(2, expect.objectContaining({ binary: 'base64' }));
        expect(sent.mock.calls[2]?.[0]).not.toHaveProperty('binary');
    });
});
