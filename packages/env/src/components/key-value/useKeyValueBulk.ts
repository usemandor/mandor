import { useRemembered } from '@mandor/ui';

import {
    bulkTextOf,
    linesOfBulk,
    type BulkMemory,
    type BulkReading,
} from './key-value-bulk-rows.js';
import type { KeyValueLine } from './key-value-line.js';

/** The bulk text of a table, whether it is open, and the two ways it changes. */
type KeyValueBulk = {
    bulk: boolean;
    bulkDraft: string;
    changeBulk: (text: string) => void;
    toggleBulk: () => void;
};

/** What a text nobody has written in remembers. */
const NOTHING: BulkMemory = { gone: [] };

/**
 * The bulk text of a table: the lines said in one text, and every change of it written as it is
 * made. The text is a draft of the lines, never their truth: when another view changes the lines
 * behind the open text, the text says the new ones and forgets the lines it had let go. It is
 * the tab's under the name of its table, so a text half written is there on return.
 */
export function useKeyValueBulk(
    lines: readonly KeyValueLine[],
    table: string,
    onLinesChange: (lines: readonly KeyValueLine[]) => void,
    reading: BulkReading = {},
): KeyValueBulk {
    const [bulk, setBulk] = useRemembered(`bulk:${table}`, false);
    const [bulkDraft, setBulkDraft] = useRemembered(`bulk-text:${table}`, '');
    /** What the text left out while it stays open, to bring back if it says it again. */
    const [memory, setMemory] = useRemembered(`bulk-gone:${table}`, NOTHING);
    /** The lines the text last said, with the text of them: what the owner held when it was last made. */
    const [said, setSaid] = useRemembered<{ lines: readonly KeyValueLine[]; text: string }>(
        `bulk-said:${table}`,
        { lines, text: '' },
    );

    // The lines win when another view changed them behind the open text. Set while drawing, so no
    // frame shows the stale text.
    if (bulk && said.lines !== lines) {
        const text = bulkTextOf(lines);

        if (text !== said.text) {
            setBulkDraft(text);
            setMemory(NOTHING);
            setSaid({ lines, text });
        }
    }

    /** Every change of the text is the table changing: the lines it says are written at once. */
    function changeBulk(text: string): void {
        const written = linesOfBulk(text, lines, memory, reading);

        setBulkDraft(text);
        setMemory(written.memory);
        setSaid({ lines, text: bulkTextOf(written.lines) });
        onLinesChange(written.lines);
    }

    function toggleBulk(): void {
        if (bulk) {
            setBulk(false);

            return;
        }

        setBulkDraft(bulkTextOf(lines));
        setMemory(NOTHING);
        setSaid({ lines, text: bulkTextOf(lines) });
        setBulk(true);
    }

    return { bulk, bulkDraft, changeBulk, toggleBulk };
}
