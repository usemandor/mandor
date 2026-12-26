import { createContext, useContext } from 'react';

import { useWritingDirection, type WritingDirection } from '../../hooks/useWritingDirection.js';

/** The physical edge of the editor the rail stands on. Left and right never follow the writing direction. */
export type RailSide = 'left' | 'right';

/** What the menu of the rail says. The words belong to whoever mounts the provider. */
export type EditorRailLabels = {
    moveLeft: string;
    moveRight: string;
    settings: string;
};

/** What the rails of a window share: the side they stand on, and what their menu can do. */
export type EditorRailSetup = {
    labels: EditorRailLabels;
    onMove: (side: RailSide) => void;
    onSettings: () => void;
    side: RailSide;
};

export const EditorRailContext = createContext<EditorRailSetup | null>(null);

/** The edge of the rail that faces the text: layers open there, never over the rail's own edge. */
const TOWARD_EDITOR: Record<RailSide, RailSide> = { left: 'right', right: 'left' };

/** The logical edge each physical side is, in each way the text runs. */
const EDGE_OF_SIDE: Record<WritingDirection, Record<RailSide, 'end' | 'start'>> = {
    ltr: { left: 'start', right: 'end' },
    rtl: { left: 'end', right: 'start' },
};

type EditorRailSide = {
    /** The logical edge of the editor the bar stands at: what belongs beside the bar leads from it. */
    barEdge: 'end' | 'start';
    side: RailSide;
    /** The physical side that layers of the bar open to. */
    towardEditor: RailSide;
};

/**
 * Where the rail around this part stands, also as the logical edge a layout is written from, and
 * the side its tooltips and palettes open to. Without a provider the bar stands on the right.
 */
export function useEditorRailSide(): EditorRailSide {
    const side = useContext(EditorRailContext)?.side ?? 'right';
    const direction = useWritingDirection();
    const far = TOWARD_EDITOR[side];

    return { barEdge: EDGE_OF_SIDE[direction][side], side, towardEditor: far };
}

/** What the menu of the rail needs, or nothing when no provider says it: then the rail has no menu. */
export function useEditorRailSetup(): EditorRailSetup | null {
    return useContext(EditorRailContext);
}
