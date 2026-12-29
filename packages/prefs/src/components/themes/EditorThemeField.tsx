import { useTranslator } from '@mandor/i18n';
import { EDITOR_THEME_PREFERENCES, type ThemeId } from '@mandor/schema';
import { CodeSample, editorThemeOf, type EditorThemeTone } from '@mandor/ui';
import { useId, useRef, useState } from 'react';

import { themeSample } from '../../lib/editor-theme-look.js';
import { makeRoomBelow } from '../../lib/make-room-below.js';
import { usePreferences } from '../../preferences-context.js';
import { EditorThemePicker } from './EditorThemePicker.js';

const [LIGHT, DARK] = EDITOR_THEME_PREFERENCES;

/** The preference each tone keeps its editor theme in. */
const CHOICES = { dark: DARK, light: LIGHT } as const;

/** The tone of the editor under each theme of the window; high contrast brings its own. */
const TONES: Record<ThemeId, EditorThemeTone | null> = {
    dark: 'dark',
    'dark-contrast': null,
    light: 'light',
    'light-contrast': null,
};

type EditorThemeFieldProps = {
    theme: ThemeId;
};

/** The theme of the code editor under one theme of the window, when that one leaves a choice. */
export function EditorThemeField({ theme }: EditorThemeFieldProps) {
    const tone = TONES[theme];

    if (tone === null) {
        return null;
    }

    return <ToneEditorTheme theme={theme} tone={tone} />;
}

type ToneEditorThemeProps = {
    theme: ThemeId;
    tone: EditorThemeTone;
};

/**
 * A sample of the editor on the ground its window theme gives it, and the list it is chosen
 * from. Walking the list tries a theme in the sample alone; the editors change once it is chosen.
 */
function ToneEditorTheme({ theme, tone }: ToneEditorThemeProps) {
    const translate = useTranslator();
    const preferences = usePreferences();
    const labelId = useId();
    const field = useRef<HTMLDivElement>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const definition = CHOICES[tone];
    const chosen = preferences.values[definition.key];
    const shown = editorThemeOf(tone, preview ?? chosen);

    return (
        <div className="flex flex-col gap-gap-control" data-part="editor-theme-field" ref={field}>
            <span className="text-sm font-semibold text-text-primary" id={labelId}>
                {translate(definition.labelKey)}
            </span>
            <div
                className="rounded-md border border-border-subtle bg-surface-card"
                data-theme={theme}
            >
                <CodeSample
                    lines={themeSample(shown, {
                        comment: translate('preferences:editorThemeSampleComment'),
                        name: translate('preferences:editorThemeSampleName'),
                    })}
                />
            </div>
            <EditorThemePicker
                chosen={editorThemeOf(tone, chosen).id}
                definition={definition}
                labelId={labelId}
                onOpen={() => {
                    // The sample stays in view over the list while a theme is walked to.
                    makeRoomBelow(field.current);
                }}
                onPick={(id) => {
                    preferences.writePreference(definition.key, id);
                }}
                onPreview={setPreview}
                tone={tone}
            />
        </div>
    );
}
