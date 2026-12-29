/**
 * The colours of a page of markdown: GitHub Light and Dark Colorblind (`@primer/primitives`), on
 * the canvas of Monaco's own editor in each mode. Its code wears the theme of the editors; only
 * the lines of a diff keep colours of their own.
 */
export const MARKDOWN_PALETTE = {
    light: {
        canvas: '#fffffe',
        'canvas-subtle': '#f6f8fa',
        fg: '#24292f',
        'fg-strong': '#1b1f24',
        'fg-muted': '#57606a',
        border: '#d0d7de',
        'code-bg': 'rgb(175 184 193 / 0.2)',
        link: '#0969da',
        note: '#0969da',
        tip: '#0969da',
        important: '#8250df',
        warning: '#9a6700',
        caution: '#b35900',
        'hl-inserted': '#0550ae',
        'hl-inserted-bg': '#ddf4ff',
        'hl-deleted': '#6f3800',
        'hl-deleted-bg': '#fff5e8',
    },
    dark: {
        canvas: '#1e1e1e',
        'canvas-subtle': '#252526',
        fg: '#c9d1d9',
        'fg-strong': '#f0f6fc',
        'fg-muted': '#8b949e',
        border: '#3c3c3c',
        'code-bg': 'rgb(110 118 129 / 0.4)',
        link: '#58a6ff',
        note: '#58a6ff',
        tip: '#58a6ff',
        important: '#a371f7',
        warning: '#d29922',
        caution: '#d47616',
        'hl-inserted': '#cae8ff',
        'hl-inserted-bg': '#0c2d6b',
        'hl-deleted': '#ffe2bb',
        'hl-deleted-bg': '#4e2906',
    },
};
