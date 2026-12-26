import { useLanguage } from '@mandor/i18n';
import type { Origin } from '@mandor/schema';
import { pageViewStore, syncNoticeOf, useShellStore } from '@mandor/shell';
import { PageGrid, PageList, type PageShape } from '@mandor/ui';
import type { ComponentType, PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import { originHealthOf, type OriginCheckState } from '../../lib/origin-health.js';
import { sortOrigins } from '../../lib/sort-origins.js';
import { OriginEntry } from './OriginEntry.js';

/** What can be done with an origin from its entry. */
export type OriginEntryActions = {
    open: (origin: Origin) => void;
    check: (origin: Origin) => void;
    askRename: (origin: Origin) => void;
    /** Answers whether the name was worth asking main about; the input stays otherwise. */
    rename: (origin: Origin, name: string) => boolean;
    cancelRename: () => void;
    askEmpty: (origin: Origin) => void;
    askRemove: (origin: Origin) => void;
};

const SHAPES: Record<PageShape, ComponentType<PropsWithChildren>> = {
    list: PageList,
    grid: PageGrid,
};

type OriginEntriesProps = {
    origins: readonly Origin[];
    checks: Readonly<Record<string, OriginCheckState>>;
    renamingId: string | null;
    actions: OriginEntryActions;
};

/** One entry per origin, in the order and the shape of the page. */
export function OriginEntries({ origins, checks, renamingId, actions }: OriginEntriesProps) {
    const language = useLanguage();
    const shape = useStore(pageViewStore, (state) => state.shapes.origins);
    const activeOriginId = useShellStore((state) => state.activeOriginId);
    // Only the open one synchronizes, so only its entry has something to say of it.
    const notice = useShellStore((state) => syncNoticeOf(state.syncState));
    const Entries = SHAPES[shape];

    return (
        <Entries>
            {sortOrigins(origins, language).map((origin) => (
                <OriginEntry
                    active={origin.id === activeOriginId}
                    health={originHealthOf(origin, checks[origin.id])}
                    key={origin.id}
                    notice={origin.id === activeOriginId ? notice : null}
                    onCheck={() => {
                        actions.check(origin);
                    }}
                    onEmpty={() => {
                        actions.askEmpty(origin);
                    }}
                    onOpen={() => {
                        actions.open(origin);
                    }}
                    onRemove={() => {
                        actions.askRemove(origin);
                    }}
                    onRenameCancel={actions.cancelRename}
                    onRenameCommit={(name) => actions.rename(origin, name)}
                    onRenameRequest={() => {
                        actions.askRename(origin);
                    }}
                    origin={origin}
                    renaming={origin.id === renamingId}
                />
            ))}
        </Entries>
    );
}
