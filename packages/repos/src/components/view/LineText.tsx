import type { ConflictLine } from '@mandor/ipc';
import { useMessages } from '@mandor/i18n';
import { DiffText } from '@mandor/ui';

type LineTextProps = { line: ConflictLine };

/** The text of a line, with what differs marked. A secret says its name and never its value. */
export function LineText({ line }: LineTextProps) {
    const messages = useMessages('conflicts');

    if (line.secret === true) {
        const label = line.text === '' ? '' : `${line.text}: `;

        return <DiffText text={`${label}${messages('secret')}`} />;
    }

    return <DiffText mark={line.mark} text={line.text} />;
}
