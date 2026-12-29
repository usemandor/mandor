import { useMessages } from '@mandor/i18n';
import { IconButton, useRemembered } from '@mandor/ui';

import { openPossibleResponse } from '../../lib/open-possible-response.js';
import type { PossibleResponse } from '../../lib/possible-responses.js';
import { PossibleResponsePicker } from './PossibleResponsePicker.js';
import { PossibleResponsePreview } from './PossibleResponsePreview.js';

type PossibleResponsesProps = {
    onClose: () => void;
    resource: string;
    responses: readonly PossibleResponse[];
};

/**
 * What the request may answer, read where its answer will stand: one example at a time, chosen
 * from the band. Choosing never leaves the panel; the tab of the example opens from its button.
 */
export function PossibleResponses({ onClose, resource, responses }: PossibleResponsesProps) {
    const labels = useMessages('requests');
    const [picked, pick] = useRemembered('possible-response', '');
    const shown = responses.find(({ id }) => id === picked) ?? responses[0];

    if (shown === undefined) {
        return null;
    }

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="possible-responses">
            <div className="flex h-header shrink-0 items-center gap-gap-icon-text px-pad-panel">
                <IconButton
                    icon="chevron-left"
                    label={labels('possibleResponsesClose')}
                    onClick={onClose}
                    size="sm"
                />
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {labels('possibleResponses')}
                </h2>
                <PossibleResponsePicker onChoose={pick} responses={responses} shown={shown} />
                <OpenTabButton resource={resource} response={shown} />
            </div>
            <PossibleResponsePreview
                example={shown.example}
                modelKey={`${resource}#possible-${shown.id}`}
            />
        </div>
    );
}

type OpenTabButtonProps = { resource: string; response: PossibleResponse };

function OpenTabButton({ resource, response }: OpenTabButtonProps) {
    const labels = useMessages('requests');

    if (response.level !== null) {
        return null;
    }

    return (
        <IconButton
            icon="external-link"
            label={labels('possibleResponseOpen')}
            onClick={() => {
                openPossibleResponse(resource, response);
            }}
            size="sm"
        />
    );
}
