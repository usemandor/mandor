/**
 * The languages the editor can be read in, by the code of the app: the ones it speaks and Monaco
 * ships a bundle for, each loaded only by a window that is read in it. English is not one of them —
 * it is written into the editor's own source, and loading a bundle to say the same words again is a
 * third of a megabyte for nothing. Monaco ships none for Hindi: its editor stays in English.
 */
const BUNDLES: Readonly<Record<string, () => Promise<unknown>>> = {
    de: () => import('monaco-editor/nls/lang/de.js'),
    es: () => import('monaco-editor/nls/lang/es.js'),
    fr: () => import('monaco-editor/nls/lang/fr.js'),
    ja: () => import('monaco-editor/nls/lang/ja.js'),
    ko: () => import('monaco-editor/nls/lang/ko.js'),
    pt: () => import('monaco-editor/nls/lang/pt-br.js'),
    ru: () => import('monaco-editor/nls/lang/ru.js'),
    zh: () => import('monaco-editor/nls/lang/zh-cn.js'),
};

/**
 * The messages the editor shows — its find widget, its context actions, what it announces — in
 * the language the window says it is read in. The bundle writes them into globals the editor
 * reads as it is evaluated, so this is awaited before the editor itself is imported, and a
 * language chosen afterwards reaches the editor when the window next opens.
 */
export async function loadEditorMessages(): Promise<void> {
    const load = BUNDLES[document.documentElement.lang];

    if (load === undefined) {
        return;
    }

    await load();
}
