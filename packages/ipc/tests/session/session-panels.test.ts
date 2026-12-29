import { describe, expect, it } from 'vitest';

import { EMPTY_UI_SESSION, uiSessionSchema } from '../../src/index.js';

const PANELS = {
    sidebarWidth: 240,
    contentSplit: 58,
    collapsedSections: ['docs'],
    splits: {},
} as const;

function panelsOf(panels: unknown): unknown {
    return uiSessionSchema.parse({ ...EMPTY_UI_SESSION, activeWorkspaceId: 'payments', panels })
        .panels;
}

describe('the panels of a session written when the sections were resized by hand', () => {
    /** Nothing reads those sizes any more; the rest of the window is what the session keeps. */
    it('drops the sizes of the sections and keeps everything else', () => {
        const sectionWeights = { payments: { collection: 0.5, docs: 1.5 } };

        expect(panelsOf({ ...PANELS, sectionWeights })).toEqual(PANELS);
    });

    it('still refuses panels that are not an object', () => {
        expect(() => panelsOf(null)).toThrow();
        expect(() => panelsOf('wide')).toThrow();
    });

    it('still refuses a key nobody ever wrote', () => {
        expect(() => panelsOf({ ...PANELS, sidebarHeight: 3 })).toThrow();
    });
});

describe('the panels of a session with the lateral hidden', () => {
    it('keeps it hidden, and the width it had', () => {
        const hidden = { ...PANELS, shownSidebarWidth: 320, sidebarWidth: 0 };

        expect(panelsOf(hidden)).toEqual(hidden);
    });

    it('forgets a remembered width that fits no lateral', () => {
        expect(panelsOf({ ...PANELS, shownSidebarWidth: 9000 })).toEqual(PANELS);
    });
});

describe('the layout of the lateral in a session', () => {
    it('leaves absent what nobody arranged', () => {
        const { sidebarWidth, contentSplit } = PANELS;

        expect(panelsOf({ sidebarWidth, contentSplit })).toEqual({
            sidebarWidth,
            contentSplit,
            splits: {},
        });
    });

    it('keeps the order and the heights', () => {
        const panels = {
            ...PANELS,
            sectionOrder: ['models', 'docs'],
            sectionHeights: { docs: 120 },
        };

        expect(panelsOf(panels)).toEqual(panels);
    });

    /** A broken value costs its own arrangement, never the session and the tabs in it. */
    it('drops a broken value alone', () => {
        const panels = {
            ...PANELS,
            collapsedSections: 'docs',
            sectionOrder: [3],
            sectionHeights: { docs: -1 },
        };

        expect(panelsOf(panels)).toEqual({
            sidebarWidth: 240,
            contentSplit: 58,
            splits: {},
        });
    });
});
