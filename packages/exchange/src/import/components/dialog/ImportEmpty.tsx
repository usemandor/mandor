import { useMessages } from '@mandor/i18n';
import { Icon } from '@mandor/icons';
import type { ErrorCode } from '@mandor/ipc';
import { Button } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { Asking, ImportSource } from '../../hooks/useImportAdd.js';
import { ImportRefused } from './ImportRefused.js';

type ImportEmptyProps = PropsWithChildren<{
    asking: readonly Asking[];
    /** The formats of the app, told so that nobody drops a document blind. */
    formats: readonly string[];
    onAdd: (from: ImportSource) => void;
    /** Why the last documents let go here were not taken. */
    refused: ErrorCode | null;
}>;

/**
 * The dialog with no documents: what the app offers besides them, above, and the place where
 * they are dropped or picked from. The whole sheet takes a drop; this place says so.
 */
export function ImportEmpty({ asking, children, formats, onAdd, refused }: ImportEmptyProps) {
    const messages = useMessages('import');

    return (
        <>
            {children}
            <div
                aria-label={messages('dropTitle')}
                className="flex min-h-0 flex-1 flex-col items-center justify-center rounded-panel border border-border-subtle text-center in-data-dropping:border-solid-accent in-data-dropping:bg-surface-accent-tint"
                data-part="import-dropzone"
                role="region"
            >
                <DropGlyph busy={asking.length > 0} />
                <p className="mt-4 text-md font-semibold text-text-primary">
                    {messages('dropTitle')}
                </p>
                <div className="mt-1">
                    <DropFormats formats={formats} refused={refused} />
                </div>
                <div className="mt-6 flex items-center gap-gap-control" data-part="import-picks">
                    <Button
                        onClick={() => {
                            onAdd('files');
                        }}
                        variant="secondary"
                    >
                        {messages('chooseFiles')}
                    </Button>
                    <Button
                        onClick={() => {
                            onAdd('folder');
                        }}
                        variant="secondary"
                    >
                        {messages('chooseFolder')}
                    </Button>
                </div>
            </div>
        </>
    );
}

/** What can be let go here, or why what was let go was not taken: one line for either. */
function DropFormats({ formats, refused }: Pick<ImportEmptyProps, 'formats' | 'refused'>) {
    if (refused !== null) {
        return <ImportRefused code={refused} />;
    }

    return (
        <p className="text-xs text-text-secondary" data-part="import-formats">
            {formats.join(' · ')}
        </p>
    );
}

/** The glyph of what comes in, or the ring that turns while the documents are looked for. */
function DropGlyph({ busy }: { busy: boolean }) {
    return (
        <span
            aria-hidden
            className="flex items-center text-text-secondary in-data-dropping:text-solid-accent motion-safe:transition-transform motion-safe:in-data-dropping:translate-y-1"
            data-part="drop-glyph"
            data-spin={busy ? '' : undefined}
        >
            <Icon name={busy ? 'loading' : 'import'} size="xl" />
        </span>
    );
}
