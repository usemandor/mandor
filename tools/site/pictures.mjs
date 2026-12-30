import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The pictures of the home page: the scene of each, how wide it is shown and what it is called. */
const SHOTS = {
    request: { scene: 'request', sizes: '(max-width: 1248px) 100vw, 1200px', alt: 'request' },
    realtime: { scene: 'realtime', sizes: '(max-width: 1248px) 100vw, 1200px', alt: 'realtime' },
    'request-crop': { scene: 'request', sizes: '1600px', alt: null },
    'realtime-crop': { scene: 'realtime', sizes: '1600px', alt: null },
    components: { scene: 'components', sizes: '1280px', alt: 'components' },
    docs: { scene: 'docs', sizes: '1280px', alt: 'docs' },
};

const THEMES = ['light', 'dark'];

/**
 * One picture as the window looks in one theme. Both are on the page and the one of the theme on
 * screen shows; the other one takes no place, so the browser never asks for it.
 */
function imageOf({ scene, sizes, alt }, { theme, code, root, words }) {
    const at = (width) => `${root}shots/${scene}-${code}-${theme}-${width}.webp`;
    const said = alt === null ? 'alt="" aria-hidden="true"' : `alt="${words[alt]}"`;

    return [
        `<img class="for-${theme}" src="${at(2560)}" srcset="${at(1280)} 1280w, ${at(2560)} 2560w"`,
        `sizes="${sizes}" width="1280" height="800" loading="lazy" decoding="async" ${said} />`,
    ].join(' ');
}

/** Every picture of the home page in the language of the page, each in both themes. */
export function shotsMarkup({ code, root, words }) {
    return Object.fromEntries(
        Object.entries(SHOTS).map(([gap, shot]) => [
            gap,
            THEMES.map((theme) => imageOf(shot, { code, root, theme, words })).join(''),
        ]),
    );
}

/** Every drawing of `site/glyphs`, by its name, to stand in the line of a text in its colour. */
export function glyphsMarkup(folder) {
    return Object.fromEntries(
        readdirSync(folder).map((file) => [
            file.slice(0, -'.svg'.length),
            readFileSync(join(folder, file), 'utf8')
                .trim()
                .replace('<svg ', '<svg class="glyph" aria-hidden="true" focusable="false" '),
        ]),
    );
}
