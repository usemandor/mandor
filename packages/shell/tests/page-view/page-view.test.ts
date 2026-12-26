import { afterEach, describe, expect, it } from 'vitest';

import {
    pageViewStore,
    readPageViews,
    setPageShape,
    setWorkspaceOrder,
} from '../../src/page-view/page-view.js';

const NEW_WINDOW = { shapes: { workspaces: 'list', origins: 'list' }, workspaceOrder: 'recent' };

afterEach(() => {
    window.localStorage.clear();
    pageViewStore.setState(pageViewStore.getInitialState());
});

describe('how a page was left', () => {
    it('shows rows, the last touched first, in a window that never changed it', () => {
        expect(readPageViews()).toEqual(NEW_WINDOW);
        expect(pageViewStore.getState()).toEqual(NEW_WINDOW);
    });

    it('keeps the shape of each page apart, and the order of the workspaces', () => {
        setPageShape('origins', 'grid');
        setWorkspaceOrder('name');

        const kept = { shapes: { workspaces: 'list', origins: 'grid' }, workspaceOrder: 'name' };

        expect(pageViewStore.getState()).toEqual(kept);
        expect(readPageViews()).toEqual(kept);
    });

    it('takes what it does not understand for what a new window shows', () => {
        window.localStorage.setItem('mandor.pageViews', '{ broken');

        expect(readPageViews()).toEqual(NEW_WINDOW);

        window.localStorage.setItem(
            'mandor.pageViews',
            JSON.stringify({ shapes: { workspaces: 'mosaic' }, workspaceOrder: 7 }),
        );

        expect(readPageViews()).toEqual(NEW_WINDOW);
    });
});
