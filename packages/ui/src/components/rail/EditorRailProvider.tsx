import { useMemo, type PropsWithChildren } from 'react';

import { EditorRailContext, type EditorRailSetup } from './rail-context.js';

type EditorRailProviderProps = PropsWithChildren<EditorRailSetup>;

/**
 * The one place a window says which side its rails stand on and what their menu does. Every rail
 * under it follows the side and moves it from its own menu; without it a rail stands on the right
 * and has no menu, which is what a test that does not mount it sees.
 */
export function EditorRailProvider({
    children,
    labels,
    onMove,
    onSettings,
    side,
}: EditorRailProviderProps) {
    const setup = useMemo(
        () => ({ labels, onMove, onSettings, side }),
        [labels, onMove, onSettings, side],
    );

    return <EditorRailContext.Provider value={setup}>{children}</EditorRailContext.Provider>;
}
