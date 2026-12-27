import { MessagesProvider } from '@mandor/i18n';
import { ROOT_GROUP_ID } from '@mandor/ipc';
import { TooltipProvider, useRemembered } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GroupGrid, shellStore, type Tab, useTab } from '../../../src/index.js';
import { declareTabKindSpec } from '../../../src/testing/tab-kind.js';

/** The tabs whose body is mounted right now, on screen or not. */
const mounted = new Set<string>();

function Body() {
    const { tabId } = useTab();
    const [count, setCount] = useRemembered('count', 0);

    useEffect(() => {
        mounted.add(tabId);

        return () => {
            mounted.delete(tabId);
        };
    }, [tabId]);

    return (
        <button
            onClick={() => {
                setCount(count + 1);
            }}
            type="button"
        >{`${tabId} pressed ${String(count)}`}</button>
    );
}

function tabFor(id: string): Tab {
    return { id, kind: 'doc', resource: `mandor://demo/payments/doc/${id}.md` };
}

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

/** The group a tab sits in. */
let right = '';
let undo = (): void => undefined;

function front(groupId: string, tabId: string): void {
    act(() => {
        shellStore.getState().setActiveTab(groupId, tabId);
    });
}

beforeEach(() => {
    mounted.clear();
    undo = declareTabKindSpec({
        body: <Body />,
        closable: true,
        icon: 'doc',
        id: 'doc',
        title: () => 'Doc',
    });
    shellStore.getState().reset();
    shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('one'));
    shellStore.getState().openTab(ROOT_GROUP_ID, tabFor('two'));
    right = shellStore.getState().splitGroup(ROOT_GROUP_ID, 'row');
    shellStore.getState().openTab(right, tabFor('three'));
});

afterEach(() => {
    cleanup();
    undo();
});

describe('what the grid keeps mounted', () => {
    it('is the body of the tab in front of each group, whatever was visited', () => {
        render(<GroupGrid />, { wrapper: Wrapper });

        expect([...mounted].toSorted()).toEqual(['three', 'two']);

        front(ROOT_GROUP_ID, 'one');

        expect([...mounted].toSorted()).toEqual(['one', 'three']);

        front(ROOT_GROUP_ID, 'two');

        expect([...mounted].toSorted()).toEqual(['three', 'two']);
    });

    it('gives a tab back what it had, over a change of tab and a rebuild of the grid', () => {
        render(<GroupGrid />, { wrapper: Wrapper });
        fireEvent.click(screen.getByRole('button', { name: 'two pressed 0' }));
        front(ROOT_GROUP_ID, 'one');
        front(ROOT_GROUP_ID, 'two');

        expect(screen.getByRole('button', { name: 'two pressed 1' })).toBeTruthy();

        act(() => {
            shellStore.getState().openTab(right, tabFor('four'));
        });

        expect(screen.getByRole('button', { name: 'two pressed 1' })).toBeTruthy();
    });
});
