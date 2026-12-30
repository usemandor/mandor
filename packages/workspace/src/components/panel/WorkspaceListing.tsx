import { useLanguage, useMessages } from '@mandor/i18n';
import type { ListedWorkspace } from '@mandor/ipc';
import { matchesFilter, pageViewStore, useFailureToast, useShellStore } from '@mandor/shell';
import {
    EmptyAction,
    EmptyActions,
    EmptyState,
    PageGrid,
    PageList,
    PageNoMatch,
    type PageShape,
    useRemembered,
} from '@mandor/ui';
import { useState, type ComponentType, type PropsWithChildren } from 'react';
import { useStore } from 'zustand';

import { sortWorkspaces } from '../../lib/sort-workspaces.js';
import { renameWorkspace } from '../../rename-workspace.js';
import { WorkspaceBar } from './WorkspaceBar.js';
import { WorkspaceCount } from './WorkspaceCount.js';
import { WorkspaceEntry } from './WorkspaceEntry.js';

const SHAPES: Record<PageShape, ComponentType<PropsWithChildren>> = {
    list: PageList,
    grid: PageGrid,
};

type WorkspaceListingProps = {
    workspaces: readonly ListedWorkspace[];
    canCreate: boolean;
    onCreate: () => void;
    onDelete: (workspace: ListedWorkspace) => void;
};

/** The workspaces of the page: the bar that narrows and orders them, the entries and their count. */
export function WorkspaceListing({
    workspaces,
    canCreate,
    onCreate,
    onDelete,
}: WorkspaceListingProps) {
    const messages = useMessages('workspace');
    const [query, setQuery] = useRemembered('workspace-query', '');

    if (workspaces.length === 0) {
        return (
            <EmptyState
                description={messages('emptyBody')}
                icon="workspace"
                title={messages('emptyTitle')}
            >
                <EmptyActions>
                    <EmptyAction disabled={!canCreate} icon="add" onClick={onCreate}>
                        {messages('newWorkspace')}
                    </EmptyAction>
                </EmptyActions>
            </EmptyState>
        );
    }

    return (
        <>
            <WorkspaceBar onQueryChange={setQuery} query={query} />
            <WorkspaceResults
                onClear={() => {
                    setQuery('');
                }}
                onDelete={onDelete}
                query={query}
                workspaces={workspaces}
            />
        </>
    );
}

type WorkspaceResultsProps = Pick<WorkspaceListingProps, 'workspaces' | 'onDelete'> & {
    query: string;
    onClear: () => void;
};

function WorkspaceResults({ workspaces, query, onClear, onDelete }: WorkspaceResultsProps) {
    const messages = useMessages('workspace');
    const shell = useMessages('shell');
    const language = useLanguage();
    const order = useStore(pageViewStore, (state) => state.workspaceOrder);
    const matching = workspaces.filter((each) => matchesFilter(query, [each.name]));

    if (matching.length === 0) {
        return (
            <PageNoMatch
                clearLabel={shell('pageClearFilter')}
                message={messages('noMatch')}
                onClear={onClear}
            />
        );
    }

    return (
        <>
            <WorkspaceEntries
                onDelete={onDelete}
                workspaces={sortWorkspaces(matching, order, language)}
            />
            <WorkspaceCount shown={matching.length} total={workspaces.length} />
        </>
    );
}

type WorkspaceEntriesProps = Pick<WorkspaceListingProps, 'workspaces' | 'onDelete'>;

function WorkspaceEntries({ workspaces, onDelete }: WorkspaceEntriesProps) {
    const notifyFailure = useFailureToast();
    const shape = useStore(pageViewStore, (state) => state.shapes.workspaces);
    const activeWorkspaceId = useShellStore((state) => state.activeWorkspaceId);
    const setActiveWorkspace = useShellStore((state) => state.setActiveWorkspace);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const Entries = SHAPES[shape];

    const commit = (workspace: ListedWorkspace, name: string): boolean => {
        const trimmed = name.trim();

        if (trimmed === '') {
            return false;
        }

        setRenamingId(null);
        renameWorkspace(workspace, trimmed, notifyFailure);

        return true;
    };

    return (
        <Entries>
            {workspaces.map((workspace) => (
                <WorkspaceEntry
                    active={workspace.id === activeWorkspaceId}
                    key={workspace.id}
                    onDelete={() => {
                        onDelete(workspace);
                    }}
                    onOpen={() => {
                        setActiveWorkspace(workspace.id);
                    }}
                    onRenameCancel={() => {
                        setRenamingId(null);
                    }}
                    onRenameCommit={(name) => commit(workspace, name)}
                    onRenameRequest={() => {
                        setRenamingId(workspace.id);
                    }}
                    renaming={workspace.id === renamingId}
                    workspace={workspace}
                />
            ))}
        </Entries>
    );
}
