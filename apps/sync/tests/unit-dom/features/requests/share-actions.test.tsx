// The line of the menu of an example that says where its answer lives. Reaches
// `ExampleShareActions`; what each choice writes is in `shared-example.test.ts`.

import { failure, success } from '@mandor/ipc';
import { REQUEST_ITEM_KIND, type CollectionItemNode } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExampleShareActions } from '../../../../src/renderer/features/requests/components/examples/ExampleShareActions.js';
import { openRowMenu } from '../../support/row-menu.js';

const NODE: CollectionItemNode = {
    itemKind: REQUEST_ITEM_KIND,
    kind: 'item',
    name: 'create',
    path: 'shop/create',
    tags: [],
};

const SAVED = { body: '{}', contentType: 'application/json', name: 'Denied', status: '401' };

function menuOf(shared: boolean): void {
    openRowMenu(
        {
            example: { key: 'Denied', mark: '401', name: 'Denied', shared },
            node: NODE,
            workspaceId: 'local',
        },
        <ExampleShareActions />,
    );
}

function onDisk(example: object): void {
    vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(
        success({
            body: { type: 'none' },
            examples: [example],
            headers: [],
            kind: 'request',
            method: 'GET',
            name: 'create',
            pathParams: [],
            query: [],
            settings: {
                followRedirects: true,
                maxRedirects: 5,
                timeoutMs: 30000,
                validateTls: true,
            },
            url: '/orders',
        }),
    );
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
});

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the line that says where the answer of an example lives', () => {
    it('offers to share an example of its own', () => {
        menuOf(false);

        expect(screen.getByRole('menuitem', { name: 'Share' })).toBeVisible();
    });

    it('offers to part a shared one', () => {
        menuOf(true);

        expect(screen.getByRole('menuitem', { name: 'Detach' })).toBeVisible();
    });

    it('says why an example that changes its request is not shared', async () => {
        onDisk({ ...SAVED, request: { url: '/orders/9' } });
        menuOf(false);

        fireEvent.click(screen.getByRole('menuitem', { name: 'Share' }));

        expect(await screen.findByText(/changes the request/u)).toBeVisible();
    });

    it('says that disk could not be read', async () => {
        vi.spyOn(window.mandor.collections, 'readItem').mockResolvedValue(failure('fs-read', 'no'));
        menuOf(false);

        fireEvent.click(screen.getByRole('menuitem', { name: 'Share' }));

        expect(await screen.findByRole('status')).toBeVisible();
    });

    it('says that the response stayed when the request cannot call it nor give it up', async () => {
        onDisk(SAVED);
        vi.spyOn(window.mandor.collections, 'writeItem').mockResolvedValue(
            failure('fs-write', 'no'),
        );
        vi.spyOn(window.mandor.response, 'delete').mockResolvedValue(failure('fs-write', 'no'));
        menuOf(false);

        fireEvent.click(screen.getByRole('menuitem', { name: 'Share' }));

        expect(await screen.findByText(/Denied.* stayed in Components/u)).toBeVisible();
    });
});
