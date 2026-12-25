import { useMessages } from '@mandor/i18n';
import type { InteropScope } from '@mandor/interop-core';
import type { ErrorCode } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';
import { Dialog, DialogBody } from '@mandor/ui';
import { useEffect, useState, type PropsWithChildren } from 'react';

import { useImportAdd, type Asking, type ImportSource } from '../../hooks/useImportAdd.js';
import { useImportStart } from '../../hooks/useImportStart.js';
import { useListedRows } from '../../hooks/useListedRows.js';
import { ImportDialogContext } from '../../import-dialog-context.js';
import { connectImportRows } from '../../import-rows-store.js';
import { DocumentBar } from '../list/DocumentBar.js';
import { DocumentList } from '../list/DocumentList.js';
import { ImportApply } from './ImportApply.js';
import { ImportEmpty } from './ImportEmpty.js';

/** The children are another way in the app offers, above the place where documents are dropped. */
type ImportDialogProps = PropsWithChildren<{
    /** The formats the app reads, by the name it shows for each. */
    formats: readonly string[];
    onClose: () => void;
    scope: InteropScope;
}>;

/**
 * The import of as many documents as are wanted: they are dropped or picked, listed by format,
 * marked, and sent to the queue, which goes on with the dialog gone. Closing it without
 * importing forgets the documents that were not started.
 */
export function ImportDialog({ children, formats, onClose, scope }: ImportDialogProps) {
    const messages = useMessages('import');
    const rows = useListedRows();
    const { add, asking, refused } = useImportAdd(scope);
    const reading = asking.length > 0 || rows.some((row) => row.state === 'reading');
    const broken = rows.filter((row) => row.state === 'unreadable').length;
    const { start, waiting } = useImportStart({
        onClose,
        reading,
        scope,
        trouble: broken + (refused === null ? 0 : 1),
    });
    const [filter, setFilter] = useState('');

    useEffect(() => connectImportRows(), []);

    function close(): void {
        fireAndForget(bridge.import.forget({ ids: 'unstarted' }));
        onClose();
    }

    return (
        // modal-policy: irreversible-confirmation — the list on screen is what gets written.
        <Dialog
            closeLabel={messages('close')}
            onEscape={() => {
                setFilter('');

                return filter !== '';
            }}
            onFilesDrop={add}
            onOpenChange={(next) => {
                if (!next) {
                    close();
                }
            }}
            open
            title={messages('import')}
        >
            <DialogBody>
                <div className="flex min-h-0 flex-1 flex-col gap-gap-bar" data-part="import-dialog">
                    <ImportDialogContext value={{ close }}>
                        <ImportContent
                            asking={asking}
                            filter={filter}
                            formats={formats}
                            listed={rows.length > 0}
                            onAdd={add}
                            onFilter={setFilter}
                            refused={refused}
                        >
                            {children}
                        </ImportContent>
                    </ImportDialogContext>
                </div>
            </DialogBody>
            <ImportApply
                onApply={start}
                refused={refused}
                shown={rows.length > 0}
                waiting={waiting}
            />
        </Dialog>
    );
}

type ImportContentProps = PropsWithChildren<{
    asking: readonly Asking[];
    filter: string;
    formats: readonly string[];
    listed: boolean;
    onAdd: (from: ImportSource) => void;
    onFilter: (filter: string) => void;
    refused: ErrorCode | null;
}>;

/** The list once there is something to list, and until then the place documents are let in. */
function ImportContent({
    asking,
    children,
    filter,
    formats,
    listed,
    onAdd,
    onFilter,
    refused,
}: ImportContentProps) {
    if (!listed) {
        return (
            <ImportEmpty asking={asking} formats={formats} onAdd={onAdd} refused={refused}>
                {children}
            </ImportEmpty>
        );
    }

    return (
        <>
            <DocumentBar asking={asking} filter={filter} onAdd={onAdd} onFilter={onFilter} />
            <DocumentList filter={filter} formats={formats} />
        </>
    );
}
