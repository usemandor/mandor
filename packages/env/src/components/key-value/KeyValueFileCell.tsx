import type { FileChoices } from '../../lib/file-choices.js';
import { FileField } from '../file/FileField.js';
import { useKeyValueTable } from './key-value-context.js';
import type { KeyValueLine } from './key-value-line.js';

type KeyValueFileCellProps = {
    files: FileChoices;
    line: KeyValueLine;
};

/** The value cell of a part that is a file; several chosen at once become one row each. */
export function KeyValueFileCell({ files, line }: KeyValueFileCellProps) {
    const table = useKeyValueTable();

    return (
        <FileField
            files={files}
            multiple
            named={{ local: line.local, value: line.value }}
            onChange={(chosen) => {
                table.fillLine(
                    line.id,
                    chosen.map(({ local, value }) => ({ local, value })),
                );
            }}
        />
    );
}
