import { useMessages } from '@mandor/i18n';
import { TitleInput } from '@mandor/ui';

import { useRenameItem } from '../../hooks/useRenameItem.js';

type SheetNameFieldProps = {
    name: string;
    resource: string;
};

/** The name of the item while the sheet is written: the same heading, writable where it stood. */
export function SheetNameField({ name, resource }: SheetNameFieldProps) {
    const sheet = useMessages('sheet');
    const rename = useRenameItem(resource);

    return (
        <h2
            className="flex items-center text-xl font-semibold text-text-primary"
            data-part="sheet-name"
        >
            <TitleInput key={resource} label={sheet('name')} onCommit={rename} value={name} />
        </h2>
    );
}
