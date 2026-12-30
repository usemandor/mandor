import { createSendableItem, REQUEST_ITEM_KIND, type SendableItem } from '@mandor/schema';
import { consoleStore, shellStore } from '@mandor/shell';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { useOpenDraft } from '../../../../src/renderer/features/requests/hooks/useOpenDraft.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';

const SENT: SendableItem = {
    ...createSendableItem({ kind: REQUEST_ITEM_KIND, name: 'Sent' }),
    url: 'http://localhost/orders',
};

function looseRequests(): SendableItem[] {
    return Object.entries(requestsStore.getState().requests)
        .filter(([resource]) => resource.includes('/loose/'))
        .map(([, request]) => request);
}

function open(files: string[]): void {
    const { result } = renderHook(useOpenDraft, { wrapper: AppProviders });

    act(() => {
        result.current({ files, item: SENT });
    });
}

beforeEach(() => {
    requestsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    consoleStore.getState().clear();
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
    shellStore.getState().reset();
    consoleStore.getState().clear();
});

describe('opening what was sent as a request', () => {
    it('opens it saved nowhere, under the word of a new request', () => {
        open([]);

        expect(looseRequests()).toEqual([
            expect.objectContaining({ url: 'http://localhost/orders' }),
        ]);
        expect(looseRequests()[0]?.name).not.toBe('Sent');
        expect(consoleStore.getState().entries).toEqual([]);
    });

    it('says which files stayed behind', () => {
        open(['photo.png', '']);

        expect(consoleStore.getState().entries).toEqual([
            expect.objectContaining({
                level: 'warn',
                text:
                    'The form sends the file photo.png: choose it in its field.\n' +
                    'The body that was sent was a file or is not text, so it cannot be opened: ' +
                    'choose the file again in the body.',
            }),
        ]);
    });
});
