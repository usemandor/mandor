import type { Origin } from '@mandor/schema';
import {
    fireAndForget,
    selectConflicts,
    shellStore,
    useFailureToast,
    useShellStore,
} from '@mandor/shell';
import { Page, useRemembered, useRememberedRef } from '@mandor/ui';
import { useCallback, useEffect } from 'react';

import { checkOrigin } from '../../lib/check-origin.js';
import type { OriginCheckState } from '../../lib/origin-health.js';
import { listOrigins } from '../../lib/list-origins.js';
import { useOriginActions } from '../../hooks/useOriginActions.js';
import { AddOriginDialog } from '../dialog/AddOriginDialog.js';
import { EmptyOriginDialog } from '../dialog/EmptyOriginDialog.js';
import { RemoveOriginDialog } from '../dialog/RemoveOriginDialog.js';
import { ConflictList } from './ConflictList.js';
import { OriginHeader } from './OriginHeader.js';
import { OriginListing } from './OriginListing.js';

type OriginsPanelProps = {
    /** Switching has an order only the app knows, so the panel asks the app to run it. */
    onSwitch: (id: string) => Promise<void>;
};

/**
 * The management page of the origins: a head that says where the work lives, what waits for an
 * answer, and the origins as a list or as cards — every remote one asked once as the page opens.
 * Main owns the list; the panel only asks.
 */
export function OriginsPanel({ onSwitch }: OriginsPanelProps) {
    const origins = useShellStore((state) => state.origins);
    const activeOriginId = useShellStore((state) => state.activeOriginId);
    const conflicts = useShellStore(selectConflicts);
    const notifyFailure = useFailureToast();
    const [checks, setChecks] = useRemembered<Record<string, OriginCheckState>>(
        'origin-checks',
        {},
    );
    // Each remote origin is asked once as it appears; asking again is a menu action, not a habit.
    const asked = useRememberedRef<Set<string>>('origin-asked', new Set());

    const check = useCallback(
        (origin: Origin, attended: boolean): void => {
            if (origin.kind === 'local') {
                return;
            }

            setChecks((before) => ({ ...before, [origin.id]: 'checking' }));
            fireAndForget(
                checkOrigin(origin.id, attended).then((result) => {
                    // A check that failed on the way reached nobody: the row never stays asking.
                    const reachable = result.ok && result.value.reachable;

                    setChecks((before) => ({ ...before, [origin.id]: reachable }));

                    if (!result.ok && attended) {
                        notifyFailure(result.error.code);
                    }
                }),
            );
        },
        [notifyFailure, setChecks],
    );

    const refresh = useCallback((): void => {
        fireAndForget(
            listOrigins().then((result) => {
                if (result.ok) {
                    shellStore.getState().setOrigins(result.value);
                }
            }),
        );
    }, []);

    useEffect(refresh, [refresh]);

    useEffect(() => {
        const unasked = origins.filter(
            (origin) => origin.kind !== 'local' && !asked.current.has(origin.id),
        );

        for (const origin of unasked) {
            asked.current.add(origin.id);
            check(origin, false);
        }
    }, [asked, check, origins]);

    const { actions, adding, emptying, removing, renamingId } = useOriginActions({
        activeOriginId,
        onSwitch,
        refresh,
    });

    return (
        <Page aria-labelledby="origins-heading">
            <OriginHeader onAdd={actions.openAdd} />
            <ConflictList conflicts={conflicts} />
            <OriginListing
                actions={{
                    ...actions,
                    check: (origin) => {
                        check(origin, true);
                    },
                    open: (origin) => {
                        fireAndForget(onSwitch(origin.id));
                    },
                }}
                checks={checks}
                origins={origins}
                renamingId={renamingId}
            />
            <AddOrigin adding={adding} onAdded={refresh} onClose={actions.closeAdd} />
            <EmptyOriginDialog
                onCancel={actions.cancelEmpty}
                onConfirm={actions.confirmEmpty}
                origin={emptying}
            />
            <RemoveOriginDialog
                onCancel={actions.cancelRemove}
                onConfirm={actions.confirmRemove}
                origin={removing}
            />
        </Page>
    );
}

function AddOrigin({
    adding,
    onAdded,
    onClose,
}: {
    adding: boolean;
    onAdded: () => void;
    onClose: () => void;
}) {
    if (!adding) {
        return null;
    }

    return <AddOriginDialog onAdded={onAdded} onClose={onClose} />;
}
