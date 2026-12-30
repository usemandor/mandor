import type { InteropScope } from '@mandor/interop-core';
import { useState, type PropsWithChildren } from 'react';

import { ImportDialog } from './ImportDialog.js';
import { ImportDoor, type ImportPlace } from './ImportDoor.js';

/**
 * The children are another way in the app offers, drawn above the dropzone while there are no
 * documents: they reach the dialog with `useImportDialog`.
 */
type ImportDialogActionProps = PropsWithChildren<{
    /** The formats the app reads, by the name it shows for each. None, no button. */
    formats: readonly string[];
    /** In the band of what it fills unless it says otherwise. */
    place?: ImportPlace | undefined;
    /** What the import brings in, which also says how it is reached. */
    scope: InteropScope;
}>;

/** The door of an import and the import that opens on top of it. */
export function ImportDialogAction({ children, formats, place, scope }: ImportDialogActionProps) {
    const [open, setOpen] = useState(false);

    if (formats.length === 0) {
        return null;
    }

    return (
        <>
            <ImportDoor
                onOpen={() => {
                    setOpen(true);
                }}
                place={place}
                scope={scope}
            />
            <OpenImport
                formats={formats}
                onClose={() => {
                    setOpen(false);
                }}
                open={open}
                scope={scope}
            >
                {children}
            </OpenImport>
        </>
    );
}

function OpenImport({
    children,
    formats,
    onClose,
    open,
    scope,
}: ImportDialogActionProps & { onClose: () => void; open: boolean }) {
    if (!open) {
        return null;
    }

    return (
        <ImportDialog formats={formats} onClose={onClose} scope={scope}>
            {children}
        </ImportDialog>
    );
}
