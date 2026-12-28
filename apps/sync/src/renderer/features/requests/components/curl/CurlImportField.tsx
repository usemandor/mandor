import { useImportDialog } from '@mandor/exchange';
import { useMessages } from '@mandor/i18n';
import { REQUEST_ITEM_KIND } from '@mandor/schema';
import { fireAndForget, shellStore } from '@mandor/shell';
import { CodeInput, StatusText, type PasteAround } from '@mandor/ui';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { useCurlReader } from '../../hooks/useCurlReader.js';
import { applyCurl } from '../../lib/apply-curl.js';
import { looksLikeCurl } from '../../lib/looks-like-curl.js';
import { openLooseRequest } from '../../lib/open-loose-request.js';

/**
 * A curl command brought in by hand, in the import: it skips the document and opens as a request
 * saved nowhere yet, filled with what the command says, in the group in front. Pasting it is
 * enough, and Enter does the same for one typed. The import closes as the request opens; a text
 * that cannot be opened stays in the field with the reason under it.
 */
export function CurlImportField() {
    const labels = useMessages('requests');
    const { close } = useImportDialog();
    const { read, tell } = useCurlReader();
    const [text, setText] = useState('');
    const [reason, setReason] = useState<string | null>(null);
    // Which reading is still wanted: a newer one, an edit or a closed import leaves it behind.
    const wanted = useRef(0);

    useEffect(
        () => () => {
            wanted.current += 1;
        },
        [],
    );

    async function open(command: string): Promise<void> {
        wanted.current += 1;

        const asked = wanted.current;

        if (!looksLikeCurl(command)) {
            setReason(labels('curlInvalid.notCurl'));

            return;
        }

        const reading = await read(command);

        if (asked !== wanted.current) {
            return;
        }

        if ('refused' in reading) {
            setReason(reading.refused);

            return;
        }

        // The dialog goes first: still up, it would take the focus back from the new request.
        flushSync(close);
        openLooseRequest(
            shellStore.getState().activeGroupId,
            REQUEST_ITEM_KIND,
            labels('httpRequest'),
            (blank) => {
                tell(blank.name, reading.parsed);

                return applyCurl(blank, reading.parsed.request);
            },
        );
    }

    function edit(next: string): void {
        // Leaving the line reports its text again: only a change takes the reason away.
        if (next === text) {
            return;
        }

        wanted.current += 1;
        setText(next);
        setReason(null);
    }

    /** A command pasted is the whole of it; anything else joins what the line already holds. */
    function paste(pasted: string, { head, tail }: PasteAround): boolean {
        const command = looksLikeCurl(pasted) ? pasted : `${head}${pasted}${tail}`;

        setText(command);
        setReason(null);
        fireAndForget(open(command));

        return true;
    }

    return (
        <div className="flex flex-col gap-gap-tight" data-part="curl-import">
            <CodeInput
                className="h-control"
                label={labels('curlImportLabel')}
                onKeyDown={(event) => {
                    if (event.key === 'Enter' && text.trim() !== '') {
                        fireAndForget(open(text));
                    }
                }}
                onPasteText={paste}
                onValueChange={edit}
                placeholder={labels('curlImportLabel')}
                value={text}
            />
            <CurlReason reason={reason} />
        </div>
    );
}

/** Why the text did not open, said quietly under the field: nothing is wrong with the window. */
function CurlReason({ reason }: { reason: string | null }) {
    if (reason === null) {
        return null;
    }

    return <StatusText className="text-xs text-text-secondary">{reason}</StatusText>;
}
