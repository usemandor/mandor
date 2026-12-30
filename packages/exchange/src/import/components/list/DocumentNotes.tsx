import { useMessages } from '@mandor/i18n';
import type { Degradation } from '@mandor/interop-core';
import { IconButton, Popover, PopoverPanel, PopoverTrigger } from '@mandor/ui';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import-rows-store.js';
import { keptNames } from '../../lib/kept-names.js';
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
                <ul className="flex max-h-80 flex-col gap-gap-control overflow-auto leading-normal">
                    {notes.map((note) => (
                        <li key={JSON.stringify(note)}>
                            {messages(`loss.${note.code}`, lossValues(note.values))}
                            <LossNames values={note.values} />
                            <KeptNames kept={note.kept} />
                        </li>
                    ))}
                </ul>
            </PopoverPanel>
        </Popover>
    );
}

type LossNamesProps = {
    values: Degradation['values'];
};

/** Which things are lost, under what says of which class they are, and how many are not named. */
function LossNames({ values }: LossNamesProps) {
    const { named, more } = values;

    if (named === undefined) {
        return null;
    }

    return (
        <p className="text-text-secondary wrap-break-word">
            {named}
            <LossMore more={more} />
        </p>
    );
}

type LossMoreProps = {
    more: string | undefined;
};

/** How many of the class are not named; nothing when all of them are. */
function LossMore({ more }: LossMoreProps) {
    const messages = useMessages('import');

    if (more === undefined) {
        return null;
    }

    return <span className="block">{messages('lossMore', { count: Number(more) })}</span>;
}

type KeptNamesProps = {
    kept: Degradation['kept'];
};

/** What stays as the person has it, part by part and in their words. */
function KeptNames({ kept }: KeptNamesProps) {
    const messages = useMessages('import');

    if (kept === undefined) {
        return null;
    }

    return (
        <p className="text-text-secondary wrap-break-word">
            {keptNames(kept, ({ part, detail = '' }) => messages(`part.${part}`, { detail }))}
        </p>
    );
}
