import { exampleItemOf } from '@mandor/collections';
import { fireAndForget, selectOpenResources, shellStore } from '@mandor/shell';

import { requestsStore } from '../requests-store.js';

import { reloadRequest } from './reload-request.js';
import { draftedExamplesOf } from './request-example-drafts.js';

/**
 * The tab of an example lets go of its draft, and of the request it read when no other tab looks
 * at that request: neither the tab of the item nor another tab of one of its examples. It runs as
 * the tab leaves, before the window is laid out again, so the resource of the tab itself is still
 * among the open ones and does not count.
 */
export function releaseExample(resource: string): void {
    requestsStore.getState().forget(resource);

    const item = exampleItemOf(resource);

    if (item === null) {
        return;
    }

    const watched = selectOpenResources(shellStore.getState()).some(
        (open) => open !== resource && (open === item || exampleItemOf(open) === item),
    );

    if (!watched) {
        requestsStore.getState().forget(item);
    }
}

/** Lets go of the draft of a request and reads its file again under what the window keeps. */
function dropDraft(resource: string): void {
    const state = requestsStore.getState();
    const pending = state.pendings[resource];

    if (pending === undefined) {
        return;
    }

    if (pending.before !== undefined) {
        state.setRequest(resource, pending.before);
    }

    state.clearPending(resource);
    state.setBarMemory(resource, { gone: [], typing: undefined });
    fireAndForget(reloadRequest(resource));
}

/**
 * Closing the tab of a request is closing it without saving: its draft goes, and so do those of
 * its examples that no tab shows. What was read stays while a tab of one of its examples needs it.
 */
export function releaseRequestItem(resource: string): void {
    const open = selectOpenResources(shellStore.getState());
    const state = requestsStore.getState();
    const unseen = draftedExamplesOf(state, resource).filter((each) => !open.includes(each));

    for (const drafted of unseen) {
        state.clearExampleDraft(drafted);
    }

    if (open.some((each) => exampleItemOf(each) === resource)) {
        dropDraft(resource);

        return;
    }

    state.forget(resource);
}
