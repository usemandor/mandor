import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { useViewMemory } from '@mandor/ui';

import type { DocSurfaceDoc } from '../../doc-view-state.js';
import { docsStore } from '../../docs-store.js';
import { goToAnchor } from '../../lib/go-to-anchor.js';
import { toggledTask } from '../../lib/toggle-task.js';
import { DocPage } from '../view/DocPage.js';

type DocReadPageProps = { doc: DocSurfaceDoc };

/**
 * The doc read as a page, put back where its reader left it. Coming back from the editor with
 * the page at the top would be the worst moment to lose the place: somebody went to look at the
 * markdown of the paragraph they were on, and would land three screens above it.
 *
 * The place is restored before the browser paints, so it is never seen at the top first.
 */
export function DocReadPage({ doc }: DocReadPageProps) {
    const pageRef = useRef<HTMLDivElement>(null);
    // Read and written by hand: nothing draws from it, and it changes on every wheel tick.
    const memory = useViewMemory();
    const top = `doc-top:${doc.place}`;
    const section = useStore(docsStore, (state) =>
        state.sought?.resource === doc.modelKey ? state.sought.section : null,
    );

    useLayoutEffect(() => {
        const page = pageRef.current;

        if (page !== null) {
            page.scrollTop = memory.read(top, 0);
        }
    }, [memory, top]);

    // A link to a section of this doc was followed: once, and past where the reader was.
    useEffect(() => {
        const page = pageRef.current;

        if (page !== null && section !== null) {
            goToAnchor(page, `#${encodeURIComponent(section)}`);
            docsStore.getState().seekSection(doc.modelKey, null);
        }
    }, [doc.modelKey, section]);

    return (
        <DocPage
            onScroll={() => {
                memory.write(top, pageRef.current?.scrollTop ?? 0);
            }}
            onTask={(line) => {
                doc.onChange(toggledTask(doc.value, line));
            }}
            pageRef={pageRef}
            value={doc.value}
        />
    );
}
