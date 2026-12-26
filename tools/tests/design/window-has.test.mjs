import { describe, expect, it } from 'vitest';

import { sourceFiles } from '../../design/source-files.mjs';
import { windowHasProblems } from '../../design/window-has.mjs';

function problemsOf(text, path = 'packages/ui/src/styles/runtime.css') {
    return windowHasProblems([{ path, text }]);
}

/** One rule of these styled the whole window again with each message that came in. */
describe('the :has() asked of the whole window', () => {
    it.each([
        "body:has([data-part='toast']) [data-part='corner-stack'] {}",
        "html:has(> body [data-part='dialog']) {}",
        ":root[data-density='compact']:has([data-part='toast']) {}",
        "#root:has(~ [data-part='dialog-scrim']) [data-part='toast-viewport'] {}",
        "[data-part='card'],\nbody:has(dialog) {}",
    ])('reports %s', (rule) => {
        expect(problemsOf(rule)).toHaveLength(1);
    });

    it('says the line it stands on, comments counted', () => {
        const [problem] = problemsOf('/* one\n   two */\nbody:has(dialog) {\n}');

        expect(problem).toContain('packages/ui/src/styles/runtime.css:3: `body:has(dialog) {`');
    });

    it.each([
        "[data-part='dialog']:has(> [data-part='dialog-close']) {}",
        ':root[data-pointing] [data-focus-frame]:has(button:focus-visible) {}',
        "[data-part='corner-stack']:has(~ * > [data-part='toast-viewport']) {}",
        '.table-body:has(tr) {}',
        '/* body:has(dialog) */',
    ])('leaves alone %s', (rule) => {
        expect(problemsOf(rule)).toEqual([]);
    });

    it('reads the sheets and nothing else', () => {
        expect(problemsOf("const RULE = 'body:has(dialog)';", 'packages/ui/src/rule.ts')).toEqual(
            [],
        );
    });

    it('finds none in the sheets of the window', async () => {
        expect(windowHasProblems(await sourceFiles())).toEqual([]);
    });
});
