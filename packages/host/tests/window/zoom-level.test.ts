import { describe, expect, it } from 'vitest';

import { keptZoomLevel, zoomFactorOf, zoomLevelAfter } from '../../src/window/zoom-level.js';

describe('the levels of the zoom of the window', () => {
    it('steps one at a time between 58 and 207 percent', () => {
        expect(zoomLevelAfter(0, 'in')).toBe(1);
        expect(zoomLevelAfter(4, 'in')).toBe(4);
        expect(zoomLevelAfter(-3, 'out')).toBe(-3);
        expect(zoomLevelAfter(3, 'reset')).toBe(0);
        expect(Math.round(zoomFactorOf(-3) * 100)).toBe(58);
        expect(Math.round(zoomFactorOf(4) * 100)).toBe(207);
    });

    it('opens at the size of the app when the file kept anything else', () => {
        expect(keptZoomLevel('{"level":2}')).toBe(2);
        expect(keptZoomLevel(null)).toBe(0);
        expect(keptZoomLevel('not json')).toBe(0);
        expect(keptZoomLevel('null')).toBe(0);
        expect(keptZoomLevel('{"level":9}')).toBe(0);
        expect(keptZoomLevel('{"level":"2"}')).toBe(0);
    });
});
