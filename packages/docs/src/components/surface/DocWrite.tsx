import { useRef } from 'react';

import type { DocSide } from '../../doc-view-state.js';
import { usePreviewChord } from '../../hooks/usePreviewChord.js';
import { DocWriteSplit } from './DocWriteSplit.js';

type DocWriteProps = DocSide;

/**
 * The doc written as markdown, in the code editor, on its own or with the page it makes beside
 * it, the way VS Code opens the preview of a `.md`: from the rail or with `Ctrl+K V`. Every key is
 * already kept, so going back to the viewer has nothing to confirm.
 */
export function DocWrite({ doc, onView, view }: DocWriteProps) {
    const box = useRef<HTMLDivElement>(null);

    usePreviewChord(box, () => {
        onView({ preview: !view.preview });
    });

    return (
        <div className="h-full min-h-0" data-part="doc-write" ref={box}>
            <DocWriteSplit doc={doc} preview={view.preview} />
        </div>
    );
}
