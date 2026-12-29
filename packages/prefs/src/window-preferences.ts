import {
    interfaceLanguageOf,
    resolvePreferenceValues,
    type PreferenceValues,
    type ResolvedPreferenceValues,
} from '@mandor/schema';

/**
 * What the window reads each preference as: what the person chose, and for the language nobody
 * chose, the one the system speaks. That one is not stored, so it follows the system.
 */
export function resolveWindowPreferences(chosen: PreferenceValues): ResolvedPreferenceValues {
    const system = { 'appearance.language': interfaceLanguageOf(navigator.languages) };

    return resolvePreferenceValues({ app: { ...system, ...chosen } });
}
