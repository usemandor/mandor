import { useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { Button, IconButton } from '@mandor/ui';

import type { FileChoices, NamedFile } from '../../lib/file-choices.js';
import { isFileAbsent, shownFileName } from '../../lib/named-file.js';

type FileFieldProps = {
    files: FileChoices;
    /** Whether several files may be chosen at once. */
    multiple: boolean;
    named: NamedFile;
    /** The files chosen, the one for this field first; an empty value takes the file out. */
    onChange: (chosen: readonly NamedFile[]) => void;
};

/**
 * The file of a field: the name of the one chosen on this computer, or the way to choose it. One
 * that is not where it was says so and stays named until another is chosen.
 */
export function FileField({ files, multiple, named, onChange }: FileFieldProps) {
    const messages = useMessages('environment');
    const name = shownFileName(files, named);

    async function choose(): Promise<void> {
        const chosen = await files.pick(multiple, named.local?.id);

        if (chosen.length > 0) {
            onChange(chosen.map((local) => ({ local, value: '' })));
        }
    }

    return (
        <span className="flex min-w-0 flex-1 items-center gap-gap-tight" data-part="file-field">
            <Button
                className="min-w-0 justify-start"
                onClick={() => {
                    fireAndForget(choose());
                }}
                size="sm"
                variant="ghost"
            >
                <span className="min-w-0 truncate" data-part="file-name">
                    {name === '' ? messages('fileChoose') : name}
                </span>
            </Button>
            <FileAbsent
                files={files}
                named={named}
                onChoose={() => {
                    fireAndForget(choose());
                }}
            />
            <FileClear files={files} named={named} onChange={onChange} />
        </span>
    );
}

type FileAbsentProps = Pick<FileFieldProps, 'files' | 'named'> & { onChoose: () => void };

/** A mark no wider than a glyph: beside it the name of the file has to stay readable. */
function FileAbsent({ files, named, onChoose }: FileAbsentProps) {
    const messages = useMessages('environment');

    if (!isFileAbsent(files, named)) {
        return null;
    }

    return (
        <IconButton
            className="shrink-0 text-text-warning"
            data-part="file-absent"
            icon="warning"
            label={messages('fileAbsent')}
            onClick={onChoose}
            size="sm"
        />
    );
}

/** The field keeps its id: only the file of this computer goes, or the path written in it. */
function FileClear({ files, named, onChange }: Omit<FileFieldProps, 'multiple'>) {
    const messages = useMessages('environment');
    const { local } = named;

    if (shownFileName(files, named) === '') {
        return null;
    }

    return (
        <IconButton
            className="shrink-0 text-text-secondary"
            icon="close"
            label={messages('fileClear')}
            onClick={() => {
                if (local !== undefined) {
                    files.forget(local.id);
                }

                onChange([{ local, value: '' }]);
            }}
            size="sm"
        />
    );
}
