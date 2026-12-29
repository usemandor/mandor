import { useMessages } from '@mandor/i18n';
import type { HistoryEntry } from '@mandor/schema';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { Button } from '@mandor/ui';
import { use } from 'react';

import { openSentDraft } from '../../lib/open-sent-draft.js';
import { OpenDraftContext } from '../../open-draft-context.js';

type HistoryOpenButtonProps = {
    entry: HistoryEntry;
};

/** Takes what was sent back to the bench, as a request nobody saved yet. */
export function HistoryOpenButton({ entry }: HistoryOpenButtonProps) {
    const labels = useMessages('history');
    const open = use(OpenDraftContext);
    const refuse = useFailureToast();

    return (
        <Button
            className="shrink-0"
            data-part="history-open-button"
            onClick={() => {
                const asked = { id: entry.id, workspaceId: entry.workspaceId };

                fireAndForget(openSentDraft(asked, { open, refuse }));
            }}
        >
            {labels('openAsRequest')}
        </Button>
    );
}
