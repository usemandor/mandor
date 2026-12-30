import { useMessages } from '@mandor/i18n';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { Card, SplitHalf, SplitPane, useRemembered } from '@mandor/ui';
import { useEffect, useEffectEvent } from 'react';

import { loadHistory } from '../../lib/load-history.js';
import { HistoryDetail } from '../detail/HistoryDetail.js';
import { HistoryList } from '../list/HistoryList.js';

type HistoryTabProps = {
    resource: string;
    workspaceId: string;
};

/** The share of the list, and the narrowest tab that still holds a send beside it. */
const LIST_SHARE = 32;
const ROOM = 720;

/**
 * The history of a workspace as a tab: the list at the left and the send it has open at the
 * right, on cards of their own with the gutter of the frame between them. The split is state of
 * the view, kept only while the tab is open; too narrow for both, the send goes under the list.
 */
export function HistoryTab({ resource, workspaceId }: HistoryTabProps) {
    const labels = useMessages('history');
    const notifyFailure = useEffectEvent(useFailureToast());
    const [split, setSplit] = useRemembered('history-split', LIST_SHARE);

    useEffect(() => {
        fireAndForget(
            loadHistory(workspaceId).then((code) => {
                if (code !== null) {
                    notifyFailure(code);
                }
            }),
        );
    }, [workspaceId]);

    return (
        <SplitPane
            className="h-full min-h-0 flex-1"
            direction="fit"
            gap="gutter"
            grip
            initial={LIST_SHARE}
            label={labels('resizeSplit')}
            max={50}
            min={22}
            onValueChange={setSplit}
            room={ROOM}
            value={split}
        >
            <SplitHalf>
                <Card>
                    <HistoryList workspaceId={workspaceId} />
                </Card>
            </SplitHalf>
            <SplitHalf>
                <HistoryDetail resource={resource} workspaceId={workspaceId} />
            </SplitHalf>
        </SplitPane>
    );
}
