import { useMessages } from '@mandor/i18n';
import { AddIcon } from '@mandor/icons';
import { Button } from '@mandor/ui';

import type { ComposedKind } from '../../../composer/composed-kind.js';
import { TRANSPORT_LABELS } from '../../../features/connections/lib/transport-labels.js';
import { useSheetActions } from '../../hooks/useSheetActions.js';
import { SHEET_KINDS } from '../../sheet-kinds.js';

type SheetNoConnectionProps = {
    kind: ComposedKind;
    name: string;
};

/** No connection of the workspace can send it: said in words, with the way to make one. */
export function SheetNoConnection({ kind, name }: SheetNoConnectionProps) {
    const sheet = useMessages('sheet');
    const connections = useMessages('connections');
    const { create } = useSheetActions(kind, name);
    const { emptyHint, transport } = SHEET_KINDS[kind];
    const named = { transport: connections(TRANSPORT_LABELS[transport]) };

    return (
        <div
            className="flex shrink-0 flex-wrap items-center gap-gap-group rounded-panel border border-border-subtle"
            data-part="sheet-none"
        >
            <p className="flex min-w-0 flex-1 flex-col text-sm text-text-secondary">
                <b className="font-semibold text-text-primary">{sheet('noConnection', named)}</b>
                {sheet(emptyHint)}
            </p>
            <Button onClick={create} variant="primary">
                <AddIcon />
                {sheet('createConnection', named)}
            </Button>
        </div>
    );
}
