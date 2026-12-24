import type { IconName } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { isApplePlatform, shortcutLabel } from '@mandor/shell';
import { EditorRail, EditorRailButton } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { DocMode, DocSurfaceView } from '../../doc-view-state.js';

type DocRailView = {
    onView: (patch: Partial<DocSurfaceView>) => void;
    view: DocSurfaceView;
};

type DocRailProps = PropsWithChildren<DocRailView>;

/** The chord the editor opens the preview with, the one VS Code gives it. */
const PREVIEW_CHORD = '$mod+KeyK KeyV';

/** Where the first button leads from each side: it never offers the side being looked at. */
const WAYS = {
    read: { icon: 'edit-code', label: 'write', to: 'write' },
    write: { icon: 'preview', label: 'read', to: 'read' },
} as const satisfies Readonly<
    Record<DocMode, { icon: IconName; label: 'read' | 'write'; to: DocMode }>
>;

/**
 * The rail of a doc: whatever the place that shows the doc puts first in it, then the way to the
 * other side and, while writing, the page beside the markdown. It is the same bar, on the same
 * side, as the one of the body editor. The way across is one button on both sides, so it stays
 * under the hand and keeps the focus while it changes what it says.
 */
export function DocRail({ children, onView, view }: DocRailProps) {
    const messages = useMessages('docs');
    const editorWords = useMessages('editor');
    const way = WAYS[view.mode];

    return (
        <EditorRail label={editorWords('rail')}>
            {children}
            <EditorRailButton
                icon={way.icon}
                label={messages(way.label)}
                onClick={() => {
                    onView({ mode: way.to });
                }}
            />
            <DocPreviewToggle onView={onView} view={view} />
        </EditorRail>
    );
}

/** The page beside the markdown, offered only where there is markdown to stand beside. */
function DocPreviewToggle({ onView, view }: DocRailView) {
    const messages = useMessages('docs');

    if (view.mode !== 'write') {
        return null;
    }

    return (
        <EditorRailButton
            active={view.preview}
            icon="preview-beside"
            label={messages('preview')}
            onClick={() => {
                onView({ preview: !view.preview });
            }}
            shortcut={shortcutLabel(PREVIEW_CHORD, isApplePlatform())}
        />
    );
}
