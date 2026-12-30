import { editor } from 'monaco-editor/editor/editor.api.js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../../src/editor/monaco/monaco-setup.js';
import type { LentRow } from '../../../src/editor/lent-rows.js';
import {
    heightOf,
    offsetOf,
    paintedHeight,
    widthOf,
} from '../../../src/editor/monaco/lent-measure.js';
import { createLentZones } from '../../../src/editor/monaco/lent-zones.js';
import type { RowSetting } from '../../../src/editor/monaco/lent-row-view.js';
import { fakeLent } from '../../support/lent-fake.js';

const SETTING: RowSetting = {
    column: 8,
    labels: fakeLent().labels,
    lineHeight: 18,
    onMore: vi.fn(),
    onOpen: vi.fn(),
};

function row(text: string, toggle: string | null = null): LentRow {
    return {
        guides: [],
        indent: 2,
        kind: 'code',
        lent: true,
        links: [],
        text,
        toggle: toggle === null ? null : { key: toggle, name: toggle, open: false },
    };
}

const onDisposal: (() => void)[] = [];

function shownEditor() {
    const host = document.body.appendChild(document.createElement('div'));
    const model = editor.createModel('{\n}', 'jsonc');
    const shown = editor.create(host, {
        dimension: { height: 600, width: 800 },
        hideCursorInOverviewRuler: true,
        minimap: { enabled: false },
        model,
        overviewRulerLanes: 0,
        scrollbar: { horizontal: 'hidden', vertical: 'hidden' },
    });

    onDisposal.push(() => {
        shown.dispose();
        model.dispose();
        host.remove();
    });

    return { host, shown };
}

/** Zones that are cleared before their editor goes, as the editor of the app does. */
function zonesOn(shown: editor.ICodeEditor, onPainted: () => void = vi.fn()) {
    const zones = createLentZones(shown, onPainted);

    onDisposal.unshift(zones.clear);

    return zones;
}

afterEach(() => {
    onDisposal.splice(0).forEach((dispose) => {
        dispose();
    });
});

describe('the blocks between the lines', () => {
    it('are painted once in view, and tell where the row of an arrow stands', () => {
        const { host, shown } = shownEditor();
        const onPainted = vi.fn();
        const zones = zonesOn(shown, onPainted);

        zones.show(
            [{ after: 1, key: 'a', order: 0, rows: [row('"a": 1'), row('"b": 2', 'b')] }],
            SETTING,
        );
        shown.render(true);

        expect(host.querySelectorAll('.mandor-lent-row')).toHaveLength(2);
        expect(onPainted).toHaveBeenCalled();
        expect(zones.rowTop('b')).toBeGreaterThanOrEqual(36);
        expect(zones.rowTop('nothing')).toBeNull();
    });

    it('are painted again in place when their rows change, and dropped when not asked for', () => {
        const { host, shown } = shownEditor();
        const zones = zonesOn(shown);

        zones.show([{ after: 1, key: 'a', order: 0, rows: [row('"a": 1')] }], SETTING);
        shown.render(true);
        const node = host.querySelector('[data-part="lent-text"]');

        zones.show([{ after: 1, key: 'a', order: 0, rows: [row('"a": 2')] }], SETTING);
        shown.render(true);

        expect(host.querySelector('[data-part="lent-text"]')).toBe(node);
        expect(node?.textContent).toBe('"a": 2');

        zones.clear();

        expect(host.querySelector('[data-part="lent-text"]')).toBeNull();
    });

    it('keep the press of the pointer from the editor, so what is painted can be selected', () => {
        const { host, shown } = shownEditor();
        const zones = zonesOn(shown);
        const heard = vi.fn();
        const select = vi.spyOn(shown, 'trigger');

        zones.show([{ after: 1, key: 'a', order: 0, rows: [row('"a": 1')] }], SETTING);
        shown.render(true);
        host.addEventListener('mousedown', heard);
        const node = host.querySelector('[data-part="lent-text"]');

        node?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        node?.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'a' }));

        expect(heard).not.toHaveBeenCalled();
        expect(select).toHaveBeenCalledWith('keyboard', 'editor.action.selectAll', null);
    });
});

describe('the blocks of an editor that wraps its lines', () => {
    it('stay inside the view and wrap as the lines do', () => {
        const { host, shown } = shownEditor();
        const zones = zonesOn(shown);
        const ask = [{ after: 1, key: 'a', order: 0, rows: [row('x'.repeat(500))] }];

        zones.show(ask, SETTING);
        shown.render(true);
        const node = host.querySelector<HTMLElement>('[data-part="lent-text"]');

        expect(node?.hasAttribute('data-wrap')).toBe(false);

        shown.updateOptions({ wordWrap: 'on' });
        zones.show(ask, SETTING);
        shown.render(true);

        expect(node?.hasAttribute('data-wrap')).toBe(true);
        expect(node?.style.maxWidth).not.toBe('');
    });
});

describe('the room rows take', () => {
    it('is a line each, more for one that wraps, and as wide as the longest', () => {
        const { shown } = shownEditor();
        const rows = [row('x'.repeat(500)), row('y')];

        expect(heightOf(shown, rows, SETTING)).toBe(36);
        expect(widthOf(rows, SETTING)).toBe(502 * 8);

        shown.updateOptions({ wordWrap: 'on' });

        expect(heightOf(shown, rows, SETTING)).toBeGreaterThan(36);
    });

    it('goes by the place in the list while nothing is laid out', () => {
        const node = document.createElement('div');

        node.append(document.createElement('div'), document.createElement('div'));

        expect(offsetOf(node, 1, 18)).toBe(18);
        expect(paintedHeight(node)).toBe(0);
    });
});
