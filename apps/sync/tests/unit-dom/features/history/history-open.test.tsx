import { failure, success } from '@mandor/ipc';
import { createSendableItem } from '@mandor/schema';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { HistoryOpenButton } from '../../../../src/renderer/features/history/components/detail/HistoryOpenButton.js';
import { openSentDraft } from '../../../../src/renderer/features/history/lib/open-sent-draft.js';
import { OpenDraftContext } from '../../../../src/renderer/features/history/open-draft-context.js';
import { AppProviders } from '../../support/app-providers.js';
import { entryOf, ID_A } from '../../support/history-fixture.js';

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

const DRAFT = { files: [], item: createSendableItem({ kind: 'request', name: 'Sent' }) };
const ASKED = { id: ID_A, workspaceId: 'demo' };

describe('opening a send as a request', () => {
    it('asks main for the send of the card and hands the request over', async () => {
        const asked = vi.spyOn(syncBridge.history, 'draft').mockResolvedValue(success(DRAFT));
        const open = vi.fn();

        render(
            <OpenDraftContext value={open}>
                <HistoryOpenButton entry={entryOf(ID_A)} />
            </OpenDraftContext>,
            { wrapper: AppProviders },
        );
        fireEvent.click(screen.getByRole('button', { name: 'Open as a request' }));

        await waitFor(() => {
            expect(open).toHaveBeenCalledWith(DRAFT);
        });
        expect(asked).toHaveBeenCalledWith(ASKED);
    });

    it('says why main could not, and opens nothing', async () => {
        vi.spyOn(syncBridge.history, 'draft').mockResolvedValue(failure('fs-read', 'gone'));

        const open = vi.fn();
        const refuse = vi.fn();

        await openSentDraft(ASKED, { open, refuse });

        expect(refuse).toHaveBeenCalledWith('fs-read');
        expect(open).not.toHaveBeenCalled();
    });
});
