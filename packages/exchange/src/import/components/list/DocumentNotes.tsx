import { useMessages } from '@mandor/i18n';
import type { Degradation } from '@mandor/interop-core';
import { IconButton, Popover, PopoverPanel, PopoverTrigger } from '@mandor/ui';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import-rows-store.js';
import { lossValues } from '../../lib/loss-values.js';

const NONE: readonly Degradation[] = [];

type DocumentNotesProps = {
    id: string;
};

/** What of a document will not come as it was: a button that opens each thing said. */
export function DocumentNotes({ id }: DocumentNotesProps) {
    const messages = useMessages('import');
    const notes = useStore(importRowsStore, (state) => state.byId[id]?.notes ?? NONE);

    if (notes.length === 0) {
        return null;
    }

    const label = messages('notes', { count: notes.length });

    return (
        <Popover>
            <PopoverTrigger>
                <IconButton
                    icon="info"
                    iconSize="sm"
                    label={label}
                    onClick={(event) => {
                        event.stopPropagation();
                    }}
                    tabIndex={-1}
                />
            </PopoverTrigger>
            <PopoverPanel align="end" label={label}>
                <ul className="flex flex-col gap-gap-control leading-normal">
                    {notes.map((note) => (
                        <li key={JSON.stringify(note)}>
                            {messages(`loss.${note.code}`, lossValues(note.values))}
                        </li>
                    ))}
                </ul>
            </PopoverPanel>
        </Popover>
    );
}
