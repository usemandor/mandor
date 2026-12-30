/* global document, NodeFilter, addEventListener, MutationObserver */
/**
 * Runs inside the window before any script of the app: it sets the preferences of the run, takes
 * the blinking and the moving out, and rewrites the volatile texts on every change, before paint.
 * The ruler beside the editor and the scrollbars go too: each is painted late, on some runs and
 * not on others.
 */
export function holdStill({ preferences, values }, steady) {
    const CSS = `*, *::before, *::after { animation-duration: 0s !important; animation-delay: 0s !important;
        transition: none !important; caret-color: transparent !important; }
        .monaco-editor .cursors-layer,
        .monaco-editor .decorationsOverviewRuler { visibility: hidden !important; }
        ::-webkit-scrollbar-thumb { background: transparent !important; }`;

    function settle() {
        const seen = {};
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);

        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
            if (node.parentElement.closest('.monaco-editor, style, script') !== null) {
                continue;
            }

            const next = steady(node.nodeValue, seen, values);

            if (next !== node.nodeValue) {
                node.nodeValue = next;
            }
        }
    }

    localStorage.setItem('mandor.preferences', JSON.stringify(preferences));
    addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');

        style.textContent = CSS;
        document.head.append(style);
        new MutationObserver(settle).observe(document.body, {
            characterData: true,
            childList: true,
            subtree: true,
        });
        settle();
    });
}
