import { ItemProvider } from '@mandor/collections';
import { TabProvider } from '@mandor/shell';
import { render } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

import { AppProviders } from '../support/app-providers.js';

type InItemProps = PropsWithChildren<{
    resource: string;
}>;

function InItem({ children, resource }: InItemProps) {
    return (
        <ItemProvider value={{ resource, saved: undefined }}>
            <TabProvider value={{ resource, tabId: resource }}>{children}</TabProvider>
        </ItemProvider>
    );
}

/** Draws something inside the tab of an item, as the window draws its sheet. */
export function drawItem(resource: string, body: PropsWithChildren['children']): void {
    render(<InItem resource={resource}>{body}</InItem>, { wrapper: AppProviders });
}
