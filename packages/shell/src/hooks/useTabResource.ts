import { use } from 'react';

import { TabProvider } from '../tab/tab-context.js';

/** The resource of the tab around a part that paints the same outside one. */
export function useTabResource(): string | undefined {
    return use(TabProvider)?.resource;
}
