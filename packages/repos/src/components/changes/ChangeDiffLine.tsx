import { useMessages } from '@mandor/i18n';
import type { ChangeDiffRow } from '@mandor/ipc';
import { DiffGutter, DiffLine, type DiffTone } from '@mandor/ui';

import { LineText } from '../view/LineText.js';

type RowLook = { tone: DiffTone; sign: string; word?: 'mark.added' | 'mark.deleted' };

const ROWS: Readonly<Record<ChangeDiffRow['kind'], RowLook>> = {
    same: { tone: 'plain', sign: '' },
    added: { tone: 'added', sign: '+', word: 'mark.added' },
    removed: { tone: 'removed', sign: '−', word: 'mark.deleted' },
};

type ChangeDiffLineProps = {
    row: ChangeDiffRow;
    /** Whether the numbers of both sides stand beside it, as in the text of a file. */
    numbered: boolean;
};

/** One line of the difference: how it went and what it reads. */
export function ChangeDiffLine({ row, numbered }: ChangeDiffLineProps) {
    const { tone, sign } = ROWS[row.kind];

    return (
        <DiffLine tone={tone}>
            <LineNumbers numbered={numbered} row={row} />
            <DiffGutter>{sign}</DiffGutter>
            <LineText line={{ ...row.line, mark: row.mark }} />
            <LineWord kind={row.kind} />
        </DiffLine>
    );
}

function LineNumbers({ row, numbered }: ChangeDiffLineProps) {
    if (!numbered) {
        return null;
    }

    return (
        <>
            <DiffGutter>{row.before}</DiffGutter>
            <DiffGutter>{row.after}</DiffGutter>
        </>
    );
}

/** The sign says it to the eye; the word says it to whoever hears the line. */
function LineWord({ kind }: { kind: ChangeDiffRow['kind'] }) {
    const messages = useMessages('changes');
    const { word } = ROWS[kind];

    if (word === undefined) {
        return null;
    }

    return <span className="sr-only">{messages(word)}</span>;
}
