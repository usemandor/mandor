import { EditorRailFrame } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type SheetProps = PropsWithChildren<{
    name: string;
}>;

/**
 * An item that no connection has taken, read as a document: its page and, beside it, its rail.
 * It has no address, sends nothing and hears nothing, so it cannot pass for a connection.
 */
export function Sheet({ children, name }: SheetProps) {
    return (
        <article aria-label={name} className="h-full min-h-0" data-part="sheet">
            <EditorRailFrame>{children}</EditorRailFrame>
        </article>
    );
}
