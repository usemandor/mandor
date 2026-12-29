import { useMessages } from '@mandor/i18n';
import type { CollectionItemNode } from '@mandor/schema';
import { MenuItem } from '@mandor/ui';

import { exampleTone } from '../../lib/example-tone.js';
import { callsResponse, type CalledResponse } from '../../lib/shared-calls.js';

type SharedChoiceProps = {
    callers: readonly CollectionItemNode[];
    response: CalledResponse & { title: string };
    onChoose: (response: CalledResponse) => void;
};

/** One shared response to put on requests: its code, its name, and how many already have it. */
export function SharedChoice({ callers, response, onChoose }: SharedChoiceProps) {
    const had = callers.filter((node) => callsResponse(node, response.name)).length;

    return (
        <MenuItem
            disabled={had === callers.length}
            onSelect={() => {
                onChoose(response);
            }}
        >
            <span
                className={`w-5 shrink-0 text-center text-2xs font-semibold tabular-nums ${exampleTone(response.status)}`}
            >
                {response.status}
            </span>
            {response.title}
            <SharedNote had={had} total={callers.length} />
        </MenuItem>
    );
}

type SharedNoteProps = { had: number; total: number };

/** Said at the end of the line only when some of the requests already call the response. */
function SharedNote({ had, total }: SharedNoteProps) {
    const labels = useMessages('requests');

    if (had === 0) {
        return null;
    }

    return (
        <span className="ms-auto ps-4 text-xs text-text-secondary" data-part="shared-note">
            {had === total ? labels('alreadyThere') : labels('inSome', { had, total })}
        </span>
    );
}
