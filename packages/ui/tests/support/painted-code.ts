import { editor } from 'monaco-editor/editor/editor.api.js';

/** A character of the code as it is painted: itself and its colour, six lowercase hex digits. */
export type Painted = [character: string, color: string];

const COLOR_RULE = /\.mtk(\d+) \{ color: #([\da-f]{6})/gi;

/** The colour of each token class, read from the sheet Monaco writes for its theme. */
function colorsOfClasses(): Map<string, string> {
    const sheets = [...document.querySelectorAll('style')].map((style) => style.textContent);

    return new Map(
        [...sheets.join('\n').matchAll(COLOR_RULE)].map((found) => [
            `mtk${found[1] ?? ''}`,
            (found[2] ?? '').toLowerCase(),
        ]),
    );
}

/**
 * The characters of `text` as the theme on paints them in `language`, spaces left out. An editor
 * of the window has to be standing: it is what writes the sheet of the theme. Monaco draws one
 * span for neighbours of one colour, so a colour is read by the character and not by the span.
 */
export async function paintedCode(text: string, language: string): Promise<Painted[]> {
    const holder = document.createElement('div');

    holder.innerHTML = await editor.colorize(text, language, {});

    const colors = colorsOfClasses();

    return [...holder.querySelectorAll('span[class*="mtk"]')].flatMap((span) => {
        const color = colors.get(span.classList[0] ?? '') ?? '';

        return Array.from(span.textContent.replaceAll(/\s/g, ''), (character): Painted => [
            character,
            color,
        ]);
    });
}

/** The colour of the first `piece` of what was painted; every colour it has, if more than one. */
export function colorOf(painted: readonly Painted[], piece: string): string {
    const code = painted.map(([character]) => character).join('');
    const sought = piece.replaceAll(/\s/g, '');
    const at = code.indexOf(sought);
    const colors = painted.slice(at, at + sought.length).map(([, color]) => color);

    return at === -1 ? 'missing' : [...new Set(colors)].join(' ');
}
