import { describe, expect, it } from 'vitest';

import { toggledTask } from '../src/lib/toggle-task.js';

describe('ticking a task of a doc', () => {
    it('ticks a box that was empty and empties one that was ticked', () => {
        expect(toggledTask('- [ ] Probar\n', 1)).toBe('- [x] Probar\n');
        expect(toggledTask('- [x] Probar\n', 1)).toBe('- [ ] Probar\n');
        expect(toggledTask('- [X] Probar\n', 1)).toBe('- [ ] Probar\n');
    });

    it('ticks the box of the line asked for, under any bullet, number or quote', () => {
        const doc = '* [ ] Uno\n+ [ ] Dos\n1. [ ] Tres\n2) [ ] Cuatro\n> - [ ] Cinco\n';

        expect(toggledTask(doc, 5)).toBe(
            '* [ ] Uno\n+ [ ] Dos\n1. [ ] Tres\n2) [ ] Cuatro\n> - [x] Cinco\n',
        );
        expect(toggledTask(doc, 4)).toContain('2) [x] Cuatro');
    });

    it('keeps the ends of line the text came with', () => {
        expect(toggledTask('- [ ] Uno\r\n- [ ] Dos\r- [ ] Tres', 3)).toBe(
            '- [ ] Uno\r\n- [ ] Dos\r- [x] Tres',
        );
    });

    it('finds the box of an item whose text starts on the line after its bullet', () => {
        expect(toggledTask('-\n  [ ] Abajo\n', 1)).toBe('-\n  [x] Abajo\n');
    });

    it('leaves the text alone for a line it does not have', () => {
        const doc = '- [ ] Uno\n';

        expect(toggledTask(doc, 0)).toBe(doc);
        expect(toggledTask(doc, 9)).toBe(doc);
    });
});
