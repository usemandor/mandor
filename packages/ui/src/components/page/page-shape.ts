import { createContext, useContext } from 'react';

/** How the entries of a page are drawn: one row each, or one card each. */
export type PageShape = 'list' | 'grid';

/** What the parts of one entry read: the shape around them and the id that names the entry. */
export const PageEntryContext = createContext<{ shape: PageShape; nameId: string }>({
    shape: 'list',
    nameId: '',
});

export const PageShapeContext = createContext<PageShape>('list');

/** The shape and name id of the entry a part belongs to. */
export function usePageEntry() {
    return useContext(PageEntryContext);
}
