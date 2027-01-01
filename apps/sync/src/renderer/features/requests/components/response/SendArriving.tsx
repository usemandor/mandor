import { ResponsePanel } from '../../../../response/ResponsePanel.js';
import { useArrivingResponse } from '../../hooks/useArrivingResponse.js';
import type { SendEntry } from '../../responses.slice.js';
import { HistoryIconButton } from './HistoryIconButton.js';
import { SendStatus } from './SendStatus.js';
import { UnansweredHalf } from './UnansweredHalf.js';

type SendArrivingProps = {
    entry: Extract<SendEntry, { state: 'sending' }>;
    resource: string;
};

/**
 * A send on its way: the half waiting for it, until the answer says it brings events; from then
 * on the same panel an answer has, filling as they come.
 */
export function SendArriving({ entry, resource }: SendArrivingProps) {
    const response = useArrivingResponse(entry.sendId);

    if (response === undefined) {
        return (
            <UnansweredHalf>
                <SendStatus entry={entry} />
            </UnansweredHalf>
        );
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="send-answer">
            <div className="min-h-0 flex-1">
                <ResponsePanel resource={resource} response={response}>
                    <HistoryIconButton />
                </ResponsePanel>
            </div>
        </div>
    );
}
