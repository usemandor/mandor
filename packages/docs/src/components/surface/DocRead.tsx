import type { DocSide } from '../../doc-view-state.js';
import { DocEmpty } from './DocEmpty.js';
import { DocReadPage } from './DocReadPage.js';

type DocReadProps = DocSide;

/**
 * The viewer: the way into a doc. It is read, its boxes are ticked and its links are followed;
 * writing it is another view, one button away in the rail.
 */
export function DocRead({ doc, onView }: DocReadProps) {
    return (
        <div className="h-full min-h-0" data-part="doc-read">
            <DocReadBody
                doc={doc}
                onWrite={() => {
                    onView({ mode: 'write' });
                }}
            />
        </div>
    );
}

function DocReadBody({ doc, onWrite }: { doc: DocReadProps['doc']; onWrite: () => void }) {
    if (doc.value.trim() === '') {
        return <DocEmpty onWrite={onWrite} />;
    }

    return <DocReadPage doc={doc} />;
}
