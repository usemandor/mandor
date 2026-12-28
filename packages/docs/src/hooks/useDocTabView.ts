import { useResourceSection } from '@mandor/shell';
import { useEffect } from 'react';

import type { DocMode, DocSurfaceView } from '../doc-view-state.js';
import { sideOfText } from '../lib/side-of-text.js';

const SIDES: Partial<Record<string, DocMode>> = { read: 'read', write: 'write' };

/**
 * How one tab is showing its doc, and how to change it. It belongs to the tab and not to the
 * file —the same doc open twice is read in one group while it is written in the other— and it is
 * kept with the sections of the resource, so the session brings the tab back on the side it was.
 *
 * The side is read off the text the first time the tab sees it and written down: a doc that
 * arrived empty is one being written, and the first letter typed into it must not turn the tab
 * into the page under the hands of whoever typed it.
 */
export function useDocTabView(
    resource: string,
    tabId: string,
    text: string | undefined,
): [DocSurfaceView, (patch: Partial<DocSurfaceView>) => void] {
    const [side, setSide] = useResourceSection(resource, '', `doc-side ${tabId}`);
    const [pane, setPane] = useResourceSection(resource, 'alone', `doc-pane ${tabId}`);
    const picked = SIDES[side];
    const view = { mode: picked ?? sideOfText(text ?? ''), preview: pane === 'split' };

    useEffect(() => {
        if (text !== undefined && picked === undefined) {
            setSide(sideOfText(text));
        }
    }, [text, picked, setSide]);

    return [
        view,
        ({ mode, preview }) => {
            if (mode !== undefined) {
                setSide(mode);
            }

            if (preview !== undefined) {
                setPane(preview ? 'split' : 'alone');
            }
        },
    ];
}
