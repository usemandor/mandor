import { afterEach, describe, expect, it } from 'vitest';

import { shellStore } from '../../src/index.js';
import {
    keepSectionHeights,
    moveSection,
    resetSectionHeights,
    sectionOrder,
} from '../../src/sidebar/section-layout.js';
import { sidebarSectionDeclarations } from '../../src/sidebar/sidebar-section-registry.js';

const cleanups = [
    sidebarSectionDeclarations.declare({ id: 'a', order: 1, title: 'shell:settings' }),
    sidebarSectionDeclarations.declare({ id: 'b', order: 2, title: 'shell:settings' }),
];

function panels() {
    return shellStore.getState().panels;
}

afterEach(() => {
    shellStore.getState().reset();
});

describe('what the session keeps of the layout', () => {
    it('writes no order for a move that leaves every section where it was', () => {
        moveSection('a', 0);

        expect(panels().sectionOrder).toBeUndefined();

        moveSection('a', 1);

        expect(sectionOrder()).toEqual(['b', 'a']);
    });

    it('keeps the heights given before and drops the ones given back', () => {
        keepSectionHeights({ a: 100 });
        keepSectionHeights({ b: 120 });
        keepSectionHeights({});

        expect(panels().sectionHeights).toEqual({ a: 100, b: 120 });

        resetSectionHeights(['a']);

        expect(panels().sectionHeights).toEqual({ b: 120 });
        cleanups.splice(0).forEach((cleanup) => {
            cleanup();
        });
    });
});
