import { EditorRailFrame } from '@mandor/ui';
import type { ComponentType, PropsWithChildren } from 'react';

import type { DocMode, DocSide } from '../../doc-view-state.js';
import { DocRail } from './DocRail.js';
import { DocRead } from './DocRead.js';
import { DocWrite } from './DocWrite.js';

type DocSurfaceProps = PropsWithChildren<DocSide>;

/** The two sides of a doc, by the mode that shows them. */
const SIDES: Readonly<Record<DocMode, ComponentType<DocSide>>> = {
    read: DocRead,
    write: DocWrite,
};

/**
 * The markdown of both apps, wherever it is: the doc of a workspace in its tab, the description
 * of a connection, of a message or of a request. It is read as a page, or written in the code
 * editor with or without its page beside it, and the rail beside it chooses which. What is
 * written inside are the buttons the place puts first in that rail: there is never a second one.
 *
 * It decides nothing about where the text lives or where the view is kept: the tab keeps it in
 * the store, a description for as long as it is on screen.
 */
export function DocSurface({ children, doc, onView, view }: DocSurfaceProps) {
    const Side = SIDES[view.mode];

    return (
        <div className="h-full min-h-0" data-mode={view.mode} data-part="doc-surface">
            <EditorRailFrame>
                <div className="h-full min-h-0 min-w-0" data-part="doc-body">
                    <Side doc={doc} onView={onView} view={view} />
                </div>
                <DocRail onView={onView} view={view}>
                    {children}
                </DocRail>
            </EditorRailFrame>
        </div>
    );
}
