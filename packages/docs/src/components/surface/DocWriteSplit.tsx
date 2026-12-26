import { useMessages } from '@mandor/i18n';
import { SplitHalf, SplitPane, type CodeEditorHandle, useRemembered } from '@mandor/ui';
import { useLayoutEffect, useRef, type RefObject } from 'react';

import type { DocSurfaceDoc } from '../../doc-view-state.js';
import { useDocScrollSync } from '../../hooks/useDocScrollSync.js';
import { toggledTask } from '../../lib/toggle-task.js';
import { DocEditor } from '../editor/DocEditor.js';
import { DocPage } from '../view/DocPage.js';

type DocWriteSplitProps = { doc: DocSurfaceDoc; preview: boolean };

/** How the two halves stand when the page is first asked for, and while nobody drags the line. */
const EVEN = 50;

/**
 * The markdown, with the page it makes beside it when that is asked for, or under it when the
 * panel is narrow. The page is not a second document: it draws the text being typed, so what it
 * shows is what will be on disk once the pause is over, and the two halves are kept on the same
 * part of it.
 *
 * The editor is the first half whether or not there is a second one, so opening and closing the
 * page leaves it mounted: the caret, the selection and the scroll stay where they were.
 */
export function DocWriteSplit({ doc, preview }: DocWriteSplitProps) {
    const messages = useMessages('docs');
    const editorRef = useRef<CodeEditorHandle>(null);
    const pageRef = useRef<HTMLDivElement>(null);
    const [split, setSplit] = useRemembered('doc-split', EVEN);
    const sync = useDocScrollSync({ editorRef, pageRef });
    const { align } = sync;

    // A page opened beside an editor that is far down starts on the part being written.
    useLayoutEffect(() => {
        if (preview) {
            align();
        }
    }, [align, preview]);

    return (
        <SplitPane
            className="h-full"
            collapsed={!preview}
            direction="fit"
            label={messages('splitHandle')}
            onValueChange={setSplit}
            value={split}
        >
            <SplitHalf className="h-full min-h-0">
                <div
                    className="h-full min-h-0"
                    data-part="doc-code"
                    onPointerEnter={sync.code.onPointerEnter}
                    role="presentation"
                >
                    <DocEditor
                        label={doc.label}
                        modelKey={doc.modelKey}
                        onChange={doc.onChange}
                        onScroll={sync.code.onScroll}
                        ref={editorRef}
                        value={doc.value}
                    />
                </div>
            </SplitHalf>
            <DocBeside
                doc={doc}
                onPointerEnter={sync.page.onPointerEnter}
                onScroll={sync.page.onScroll}
                pageRef={pageRef}
                preview={preview}
            />
        </SplitPane>
    );
}

type DocBesideProps = DocWriteSplitProps & {
    onPointerEnter: () => void;
    onScroll: () => void;
    pageRef: RefObject<HTMLDivElement | null>;
};

/** The second half: the page, for as long as it is asked for. */
function DocBeside({ doc, onPointerEnter, onScroll, pageRef, preview }: DocBesideProps) {
    if (!preview) {
        return null;
    }

    return (
        <SplitHalf className="h-full min-h-0">
            <div
                className="h-full min-h-0"
                data-part="doc-beside"
                onPointerEnter={onPointerEnter}
                role="presentation"
            >
                <DocPage
                    onScroll={onScroll}
                    onTask={(line) => {
                        doc.onChange(toggledTask(doc.value, line));
                    }}
                    pageRef={pageRef}
                    value={doc.value}
                />
            </div>
        </SplitHalf>
    );
}
