import { describe, expect, it } from 'vitest';

import { windowSeen } from '../../src/window/window-seen.js';

type Shape = { destroyed?: boolean; minimized?: boolean; visible?: boolean };

function windowOf({ destroyed = false, minimized = false, visible = true }: Shape) {
    return {
        isDestroyed: () => destroyed,
        isMinimized: () => minimized,
        isVisible: () => visible,
    };
}

describe('whether the window can be seen', () => {
    it('is while it is shown, focused or not', () => {
        expect(windowSeen(windowOf({}))).toBe(true);
    });

    it('is not while minimized, hidden or gone', () => {
        expect(windowSeen(windowOf({ minimized: true }))).toBe(false);
        expect(windowSeen(windowOf({ visible: false }))).toBe(false);
        expect(windowSeen(windowOf({ destroyed: true }))).toBe(false);
    });
});
