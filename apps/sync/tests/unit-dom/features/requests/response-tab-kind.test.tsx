// The tab of a shared response as Mandor Request draws it. Reaches `ResponseTabKind`,
// `ResponsePanel`, `ResponseStatusCode` and `open-caller`.

import { modelsStore, settleResponse } from '@mandor/models';
import { success } from '@mandor/ipc';
import { selectOpenResources, shellStore, tabKindOf } from '@mandor/shell';
import { DrawnTabPart, translatorIn } from '@mandor/shell/testing/tab-kind';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openCaller } from '../../../../src/renderer/app/open-caller.js';
import { ResponseTabKind } from '../../../../src/renderer/features/requests/index.js';
import { AppProviders } from '../../support/app-providers.js';
import { flush } from '../../support/flush.js';

const RESOURCE = 'mandor://local/local/response/Denied';

function Tab() {
    return (
        <>
            <ResponseTabKind onOpenItem={openCaller} unwrittenMarks={{}} />
            <DrawnTabPart kind="response" part="indicator" resource={RESOURCE} tabId="t1" />
            <DrawnTabPart kind="response" part="body" resource={RESOURCE} tabId="t1" />
        </>
    );
}

beforeEach(() => {
    vi.restoreAllMocks();
    modelsStore.getState().reset();
    shellStore.getState().reset();
    shellStore.getState().setOrigins([{ id: 'local', name: 'Local', kind: 'local' }]);
    shellStore.setState({ activeOriginId: 'local', activeWorkspaceId: 'local' });
    modelsStore
        .getState()
        .setTree([
            { kind: 'response', name: 'Denied', path: 'Denied', status: '401', title: 'Denied' },
        ]);
    vi.spyOn(window.mandor.response, 'read').mockResolvedValue(
        success({
            body: '{"error": "no"}',
            contentType: 'application/json',
            folder: '',
            name: 'Denied',
            status: '401',
        }),
    );
});

afterEach(() => {
    cleanup();
    modelsStore.getState().reset();
    shellStore.getState().reset();
});

describe('the tab of a shared response', () => {
    it('wears its code and edits it with the editor of an example', async () => {
        const write = vi.spyOn(window.mandor.response, 'write');
        const view = render(<Tab />, { wrapper: AppProviders });

        await flush();

        expect(
            view.container.querySelector('[data-part="response-status-code"]'),
        ).toHaveTextContent('401');
        expect(screen.getByRole('tab', { name: 'Body' })).toBeVisible();
        expect(screen.getByRole('tab', { name: /Used in/u })).toBeVisible();

        const editor = await editorAt(0);

        editor.typeOver('{"error": "denied"}');
        await act(() => settleResponse('local', 'Denied'));

        expect(write).toHaveBeenCalledWith(
            expect.objectContaining({
                body: expect.stringContaining('"denied"') as string,
                name: 'Denied',
                status: '401',
            }),
        );
        // What is written is the answer: the name of the file says who it is.
        expect(write.mock.calls[0]?.[0]).not.toHaveProperty('folder');
        expect(tabKindOf('response').title(RESOURCE, translatorIn('en'))).toBe('Denied');
    });
});

describe('a request that calls a component', () => {
    it('opens as any other', () => {
        const resource = openCaller({
            aside: false,
            section: undefined,
            itemKind: 'request',
            path: 'shop/create',
            workspaceId: 'local',
        });

        expect(selectOpenResources(shellStore.getState())).toEqual([resource]);
    });
});
