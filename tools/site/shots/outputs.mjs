import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The width a picture of the site is laid out at; its other width is the same, twice as sharp. */
const SITE_WIDTH = 1280;

const SITE_WIDTHS = [1280, 2560];

/** The languages of the apps, each one a folder of texts: a picture is taken in all of them. */
export const LANGUAGES = readdirSync(join(import.meta.dirname, '../../../packages/i18n/src/lang'));

const THEMES = ['light', 'dark'];

/** Which files each kind of scene draws, with the language, the theme and the sharpness of each. */
const KINDS = {
    /** A picture of the documentation, one per language and per theme. */
    docs: (name) =>
        LANGUAGES.flatMap((language) =>
            THEMES.map((theme) => ({
                file: `site/docs/shots/${name}-${language}-${theme}.webp`,
                language,
                scale: 1,
                theme,
            })),
        ),
    /** A picture of the landing page and the READMEs, per language, per theme and at every width they ask for. */
    site: (name) =>
        LANGUAGES.flatMap((language) =>
            THEMES.flatMap((theme) =>
                SITE_WIDTHS.map((width) => ({
                    file: `site/shots/${name}-${language}-${theme}-${String(width)}.webp`,
                    language,
                    scale: width / SITE_WIDTH,
                    theme,
                })),
            ),
        ),
    /** The picture a link to the site shows. */
    card: () => [{ file: 'site/shots/card.png', language: 'en', scale: 1, theme: 'light' }],
};

/** Every language one scene is drawn in. */
export function languagesOf(scene) {
    return [...new Set(outputsOf(scene).map((output) => output.language))];
}

/** Every file one scene draws. */
export function outputsOf({ kind, name }) {
    return KINDS[kind](name);
}
