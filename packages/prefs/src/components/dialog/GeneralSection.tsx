import { PreferenceRows } from './PreferenceRows.js';

/**
 * What every app opens its settings with: the language first, with how the window treats its tabs
 * and its notices, then how its editors write.
 */
export function GeneralSection() {
    return (
        <div className="flex flex-col gap-gap-section" data-part="general-section">
            <PreferenceRows section="interface" titleKey="preferences:interfaceGroup" />
            <PreferenceRows section="editor" titleKey="preferences:editorGroup" />
        </div>
    );
}
