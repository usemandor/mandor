/** The width a picture of the site is laid out at; its other widths are the same, sharper. */
const SITE_WIDTH = 1280;

const SITE_WIDTHS = [1280, 1920, 2560, 3840];

const THEMES = ['light', 'dark'];

/** Which files each kind of scene draws, with the language, the theme and the sharpness of each. */
const KINDS = {
    /** A picture of the documentation, one per language of the site and per theme. */
    docs: (name) =>
        ['en', 'es'].flatMap((language) =>
            THEMES.map((theme) => ({
                file: `site/docs/shots/${name}-${language}-${theme}.png`,
                language,
                scale: 1,
                theme,
            })),
        ),
    /** A picture of the landing page and the READMEs, one window at every width they ask for. */
    site: (name) =>
        THEMES.flatMap((theme) =>
            SITE_WIDTHS.map((width) => ({
                file: `site/shots/${name}-${theme}-${String(width)}.webp`,
                language: 'en',
                scale: width / SITE_WIDTH,
                theme,
            })),
        ),
    /** The picture a link to the site shows. */
    card: () => [{ file: 'site/shots/card.png', language: 'en', scale: 1, theme: 'light' }],
};

/** Every file one scene draws. */
export function outputsOf({ kind, name }) {
    return KINDS[kind](name);
}
