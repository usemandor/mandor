import type { ResolvedPreferenceValues } from '@mandor/schema';
import { DEFAULT_EDITOR_THEMES, followCodeColors, setEditorThemes } from '@mandor/ui';
import { useLayoutEffect } from 'react';

/**
 * Hands the editors and the code blocks of the window the themes the person chose, and keeps the
 * colours of the blocks following the one in use. The window that unmounts gives back the
 * editors' own.
 */
export function useAppliedEditorThemes(values: ResolvedPreferenceValues): void {
    const dark = values['appearance.editorThemeDark'];
    const light = values['appearance.editorThemeLight'];

    useLayoutEffect(() => {
        setEditorThemes({ dark, light });

        return () => {
            setEditorThemes(DEFAULT_EDITOR_THEMES);
        };
    }, [dark, light]);

    useLayoutEffect(() => followCodeColors(), []);
}
