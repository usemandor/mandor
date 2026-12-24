import { describe, expect, it, vi } from 'vitest';

import { onItemWritten, tellItemWritten } from '../../../src/renderer/composer/item-written.js';

describe('who hears an item written from the window', () => {
    it('tells every listener what was written and by whom, until it stops listening', () => {
        const first = vi.fn();
        const second = vi.fn();
        const stopFirst = onItemWritten(first);
        const stopSecond = onItemWritten(second);

        tellItemWritten('saludo', 'tab');
        stopFirst();
        tellItemWritten('saludo', 'connection');
        stopSecond();

        expect(first.mock.calls).toEqual([['saludo', 'tab']]);
        expect(second.mock.calls).toEqual([
            ['saludo', 'tab'],
            ['saludo', 'connection'],
        ]);
    });
});
