import { leavesOf, ROOT_GROUP_ID } from '@mandor/ipc';
import { GRAPHQL_REQUEST_ITEM_KIND, REQUEST_ITEM_KIND } from '@mandor/schema';
import { availableCommands, shellStore, tabKindOf } from '@mandor/shell';
import { translatorIn } from '@mandor/shell/testing/tab-kind';
import { TabStripOf } from '@mandor/shell/testing/tab-strip';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GraphqlItemKind } from '../../../../src/renderer/features/requests/GraphqlItemKind.js';
import { NewLooseRequestAction } from '../../../../src/renderer/features/requests/components/strip/NewLooseRequestAction.js';
import { LooseRequestTabKind } from '../../../../src/renderer/features/requests/LooseRequestTabKind.js';
import {
    LOOSE_REQUEST_TAB_KIND,
    looseResource,
} from '../../../../src/renderer/features/requests/lib/loose-resource.js';
import { RequestItemKind } from '../../../../src/renderer/features/requests/RequestItemKind.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { saveToQuestion } from '../../../../src/renderer/features/requests/save-to-question.js';
import { AppProviders } from '../../support/app-providers.js';
import { httpItem } from '../../support/http-item.js';

const RESOURCE = looseResource('Local', 'local', 'a1b2');

let unregister: () => void = () => undefined;

beforeEach(() => {
    requestsStore.getState().reset();
    saveToQuestion.setState({ asking: null });
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    unregister = render(<LooseRequestTabKind />, { wrapper: AppProviders }).unmount;
});

afterEach(() => {
    cleanup();
    unregister();
    requestsStore.getState().reset();
    saveToQuestion.setState({ asking: null });
    shellStore.getState().reset();
});

describe('the tab of a request saved nowhere (loose-request-tab-kind)', () => {
    it('is titled by the name the request wears, and by the word while it has none', () => {
        const kind = tabKindOf(LOOSE_REQUEST_TAB_KIND);

        expect(kind.title(RESOURCE, translatorIn('en'))).toBe('HTTP request');

        requestsStore.getState().setRequest(RESOURCE, httpItem({ name: 'Orders' }));

        expect(kind.title(RESOURCE, translatorIn('en'))).toBe('Orders');
    });

    it('is drawn as a request, not as the act of sending one', () => {
        expect(tabKindOf(LOOSE_REQUEST_TAB_KIND).icon).toBe('http');
    });

    it('asks before closing only once edited, and never comes back once closed', () => {
        const kind = tabKindOf(LOOSE_REQUEST_TAB_KIND);
        const blank = httpItem({ name: 'Orders' });

        requestsStore.getState().setRequest(RESOURCE, blank);

        expect(kind.dirty?.('t', RESOURCE)).toBe(false);
        expect(kind.reopenable).toBe(false);

        requestsStore.getState().setPending(RESOURCE, { before: blank, request: blank });

        expect(kind.dirty?.('t', RESOURCE)).toBe(true);
    });

    it('lets the request go with its tab', () => {
        requestsStore.getState().setRequest(RESOURCE, httpItem({ name: 'Orders' }));
        tabKindOf(LOOSE_REQUEST_TAB_KIND).release?.('t', RESOURCE);

        expect(requestsStore.getState().requests[RESOURCE]).toBeUndefined();
    });

    it('asks where it goes when it is saved as it closes, and stays loose when kept', async () => {
        let saving: Promise<unknown> | undefined;

        act(() => {
            saving = tabKindOf(LOOSE_REQUEST_TAB_KIND).save?.('t', RESOURCE);
        });

        expect(saveToQuestion.getState().asking).toMatchObject({
            reopen: false,
            resource: RESOURCE,
        });

        act(() => {
            saveToQuestion.getState().answer(false);
        });

        await expect(saving).resolves.toBe('kept');
    });
});

/** The requests saved nowhere, as the window holds them: kind and name. */
function looseRequests(): { kind: string; name: string }[] {
    return Object.values(requestsStore.getState().requests).map(({ kind, name }) => ({
        kind,
        name,
    }));
}

describe('the add of the strip (new-loose-request-action)', () => {
    let kinds: () => void = () => undefined;

    beforeEach(() => {
        kinds = render(
            <>
                <RequestItemKind />
                <GraphqlItemKind />
            </>,
            { wrapper: AppProviders },
        ).unmount;
    });

    afterEach(() => {
        cleanup();
        kinds();
    });

    function openAddMenu(): void {
        render(
            <TabStripOf groupId={ROOT_GROUP_ID}>
                <NewLooseRequestAction />
            </TabStripOf>,
            { wrapper: AppProviders },
        );
        fireEvent.pointerDown(screen.getByRole('button', { name: 'New request' }), {
            button: 0,
            ctrlKey: false,
        });
    }

    it('opens a request of HTTP saved nowhere in the group of its strip', async () => {
        openAddMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'HTTP request' }));

        await waitFor(() => {
            expect(looseRequests()).toEqual([{ kind: REQUEST_ITEM_KIND, name: 'HTTP request' }]);
        });

        const tabs = leavesOf(shellStore.getState().grid).flatMap((leaf) => leaf.tabs);

        expect(tabs.map((tab) => tab.kind)).toEqual([LOOSE_REQUEST_TAB_KIND]);
    });

    it('opens a GraphQL request saved nowhere, named after its kind', async () => {
        openAddMenu();
        fireEvent.click(await screen.findByRole('menuitem', { name: 'GraphQL request' }));

        await waitFor(() => {
            expect(looseRequests()).toEqual([
                { kind: GRAPHQL_REQUEST_ITEM_KIND, name: 'GraphQL request' },
            ]);
        });
    });
});

describe('the commands of the palette for a new request (useNewRequestCommands)', () => {
    function run(id: string): void {
        const state = shellStore.getState();
        const command = availableCommands(state).find((each) => each.id === id);

        if (command === undefined) {
            throw new Error(`the palette does not offer ${id}`);
        }

        act(() => {
            command.run(state);
        });
    }

    it('opens a request of HTTP or a GraphQL one saved nowhere, in the group in front', () => {
        run('request.new');
        run('request.newGraphql');

        expect(looseRequests()).toEqual([
            { kind: REQUEST_ITEM_KIND, name: 'HTTP request' },
            { kind: GRAPHQL_REQUEST_ITEM_KIND, name: 'GraphQL request' },
        ]);
    });

    it('is not offered with no workspace to send from', () => {
        shellStore.setState({ activeWorkspaceId: null });

        const ids = availableCommands(shellStore.getState()).map(({ id }) => id);

        expect(ids).not.toContain('request.new');
        expect(ids).not.toContain('request.newGraphql');
    });
});
