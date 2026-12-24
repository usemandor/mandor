import type { PageShape } from '@mandor/ui';
import { createStore } from 'zustand/vanilla';

/** The pages that list things and remember how they were left. */
export type PageKey = 'workspaces' | 'origins';

/** The orders the workspaces can be listed in: the last touched first, or by name. */
export type WorkspaceOrder = 'recent' | 'name';

type PageViews = {
    shapes: Record<PageKey, PageShape>;
    workspaceOrder: WorkspaceOrder;
};

const PAGE_VIEWS_KEY = 'mandor.pageViews';

/** What can be kept, the one a new window shows first. */
const SHAPES: readonly PageShape[] = ['list', 'grid'];
const ORDERS: readonly WorkspaceOrder[] = ['recent', 'name'];

function shapeFrom(value: unknown): PageShape {
    return SHAPES.find((shape) => shape === value) ?? 'list';
}

function orderFrom(value: unknown): WorkspaceOrder {
    return ORDERS.find((order) => order === value) ?? 'recent';
}

function fieldOf(value: unknown, field: string): unknown {
    if (typeof value !== 'object' || value === null) {
        return undefined;
    }

    return (value as Record<string, unknown>)[field];
}

/** What was kept on this machine; whatever is missing or unknown is what a new window shows. */
export function readPageViews(): PageViews {
    let kept: unknown;

    try {
        kept = JSON.parse(window.localStorage.getItem(PAGE_VIEWS_KEY) ?? 'null');
    } catch {
        kept = null;
    }

    const shapes = fieldOf(kept, 'shapes');

    return {
        shapes: {
            workspaces: shapeFrom(fieldOf(shapes, 'workspaces')),
            origins: shapeFrom(fieldOf(shapes, 'origins')),
        },
        workspaceOrder: orderFrom(fieldOf(kept, 'workspaceOrder')),
    };
}

// store-scope: window — how a page is looked at is the person's, and a switch of origin keeps it.
export const pageViewStore = createStore<PageViews>(() => readPageViews());

function keep(views: PageViews): void {
    pageViewStore.setState(views);
    window.localStorage.setItem(PAGE_VIEWS_KEY, JSON.stringify(views));
}

export function setPageShape(page: PageKey, shape: PageShape): void {
    const views = pageViewStore.getState();

    keep({ ...views, shapes: { ...views.shapes, [page]: shape } });
}

export function setWorkspaceOrder(workspaceOrder: WorkspaceOrder): void {
    keep({ ...pageViewStore.getState(), workspaceOrder });
}
