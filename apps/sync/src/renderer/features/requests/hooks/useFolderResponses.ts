import { folderOfResource, scheduleFolderSettingsWrite, useFolderChain } from '@mandor/env';
import { useMessages } from '@mandor/i18n';
import { exampleKeys, type ResponseExample } from '@mandor/schema';
import { useFailureToast, useResourceSection, useTab } from '@mandor/shell';
import { useState } from 'react';

import {
    responseKeyed,
    withCopiedResponse,
    withNewResponse,
    withoutResponse,
    withRenamedResponse,
    withResponse,
    type ResponsesChange,
} from '../lib/folder-responses.js';
import { useRemovedResponseToast } from './useRemovedResponseToast.js';

const NONE: readonly ResponseExample[] = [];

/** The answers a collection or a folder declares, as its tab works them. */
export type FolderResponsesView = {
    /** The name of the group. */
    name: string;
    path: string;
    /** Who the tab shows: the identity of the texts its editors hold. */
    resource: string;
    responses: readonly ResponseExample[];
    /** The key of the one in sight; `undefined` while there is none. */
    selected: string | undefined;
    /** The key of the one whose name is being typed. */
    renaming: string | null;
    add: () => void;
    duplicate: (key: string) => void;
    edit: (next: ResponseExample) => void;
    remove: (key: string) => void;
    rename: (key: string, name: string) => void;
    select: (key: string) => void;
    startRenaming: (key: string | null) => void;
};

/**
 * The answers of the group of the tab, read from the first level of its chain and written as the
 * rest of its settings are: shown at once, saved a moment after. `null` until the group is read.
 */
export function useFolderResponses(): FolderResponsesView | null {
    const { resource } = useTab();
    const group = useGroupOfTab(resource);
    const [chosen, select] = useResourceSection(resource, '', 'folder-response');
    const [renaming, startRenaming] = useState<string | null>(null);
    const messages = useMessages('requests');
    const notifyFailure = useFailureToast();
    const removed = useRemovedResponseToast();

    if (group === null) {
        return null;
    }

    const { path, responses, workspaceId } = group;
    const keys = exampleKeys(responses);
    const selected = keys.includes(chosen) ? chosen : keys[0];

    function write(next: ResponseExample[]): void {
        scheduleFolderSettingsWrite(workspaceId, path, { responses: next }, notifyFailure);
    }

    function show(change: ResponsesChange | null): void {
        if (change !== null) {
            write(change.responses);
            select(change.key);
        }
    }

    return {
        name: group.name,
        path,
        resource,
        responses,
        selected,
        renaming,
        add: () => {
            const change = withNewResponse(responses, messages('folderResponseName'));

            show(change);
            startRenaming(change.key);
        },
        duplicate: (key) => {
            show(withCopiedResponse(responses, key, messages('copySuffix')));
        },
        edit: (next) => {
            if (selected !== undefined) {
                write(withResponse(responses, selected, next));
            }
        },
        remove: (key) => {
            const at = keys.indexOf(key);
            const gone = responseKeyed(responses, key);

            if (gone === undefined) {
                return;
            }

            write(withoutResponse(responses, key));
            removed(workspaceId, path, { at, response: gone, show });
        },
        rename: (key, name) => {
            show(withRenamedResponse(responses, key, name));
        },
        select,
        startRenaming,
    };
}

type Group = {
    name: string;
    path: string;
    responses: readonly ResponseExample[];
    workspaceId: string;
};

/** The collection or the folder of the tab, once it is read; a workspace declares no answers. */
function useGroupOfTab(resource: string): Group | null {
    const place = folderOfResource(resource);
    const own = useFolderChain(place?.workspaceId ?? null, place?.path ?? null)[0];

    if (place === null || own === undefined || own.level === 'workspace') {
        return null;
    }

    return {
        name: own.name,
        path: place.path,
        responses: own.settings.responses ?? NONE,
        workspaceId: place.workspaceId,
    };
}
