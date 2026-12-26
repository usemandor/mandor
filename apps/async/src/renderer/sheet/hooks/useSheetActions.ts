import { useItem } from '@mandor/collections';
import { useMessages } from '@mandor/i18n';
import { fireAndForget, useFailureToast, useTab } from '@mandor/shell';

import type { ComposedKind } from '../../composer/composed-kind.js';
import { openHere, openInNew } from '../lib/open-from-sheet.js';
import { SHEET_KINDS } from '../sheet-kinds.js';

type SheetActions = {
    create: () => void;
    open: (connectionId: string) => void;
};

/** The two ways out of a sheet: onto a connection there is, or onto one made for the item. */
export function useSheetActions(kind: ComposedKind, name: string): SheetActions {
    const { resource } = useItem();
    const { tabId } = useTab();
    const connections = useMessages('connections');
    const notifyFailure = useFailureToast();
    const from = { kind, name, resource, tabId };

    return {
        create: () => {
            fireAndForget(
                openInNew(from, {
                    connectionName: connections('newConnection'),
                    notify: (code) => {
                        notifyFailure(code);
                    },
                    transport: SHEET_KINDS[kind].transport,
                }),
            );
        },
        open: (connectionId) => {
            fireAndForget(openHere(from, connectionId, notifyFailure));
        },
    };
}
