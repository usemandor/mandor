import type { CodeEditorHandle } from '@mandor/ui';
import { useEffect } from 'react';

import { takeArrival, useArrival, type ArrivalPart } from '../arrival/arrival.js';

type EditorPlace = {
    /** Nothing outside a tab, where nobody asks to be taken. */
    resource: string | undefined;
    part: ArrivalPart;
    /** For editors that share a part, like the two moments of a script. */
    row?: string | undefined;
};

/**
 * Takes the caret of an editor to the call of a model somebody asked for in it. The call is
 * searched in the text as it is now, so what was written since is not stepped on; a text that
 * no longer calls the model is left where it was.
 */
export function useEditorArrival(
    editorOf: () => CodeEditorHandle | null,
    { resource, part, row }: EditorPlace,
    text: string | undefined,
): void {
    const arrival = useArrival(resource, part);

    useEffect(() => {
        if (arrival === null || arrival.row !== row || text === undefined) {
            return;
        }

        if (editorOf()?.selectReference(arrival.name, arrival.after) === true) {
            takeArrival(arrival);
        }
    }, [arrival, editorOf, row, text]);
}
