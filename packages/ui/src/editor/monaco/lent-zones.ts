import { editor } from 'monaco-editor/editor/editor.api.js';

import type { LentRow } from '../lent-rows.js';
import { heightOf, offsetOf, paintedHeight, widthOf } from './lent-measure.js';
import { paintRows, type RowSetting } from './lent-row-view.js';
import { holdLentTone } from './lent-tone-sheet.js';

/** The rows under one written line. */
export type LentZoneAsk = { key: string; after: number; order: number; rows: readonly LentRow[] };

type Zone = {
    id: string;
    delegate: editor.IViewZone;
    node: HTMLElement;
    /** Lets go of the colours of lent text. */
    release: () => void;
    rows: readonly LentRow[];
    signature: string;
    /** Rows are built the first time the zone comes into view. */
    painted: boolean;
    /** What the rows turned out to take once painted, when lines wrap; `null` until measured. */
    measured: number | null;
    /** Where the zone stands in the view, in pixels; `null` out of it. */
    top: number | null;
};

export type LentZones = {
    clear: () => void;
    /** The top, in the view, of the row that carries the arrow of a key. */
    rowTop: (key: string) => number | null;
    show: (asks: readonly LentZoneAsk[], setting: RowSetting) => void;
};

/** Longer than any view is tall, past which Monaco parks a zone it does not draw. */
const PARKED = -100_000;

/** The pointer is the browser's here, so what is painted can be selected and copied. */
function lentNode(shown: editor.ICodeEditor): HTMLElement {
    const node = document.createElement('div');
    const keep = (event: Event): void => {
        event.stopPropagation();
    };

    node.className = 'mandor-lent';
    node.dataset['part'] = 'lent-text';
    node.tabIndex = -1;
    node.addEventListener('mousedown', keep);
    node.addEventListener('pointerdown', keep);
    node.addEventListener('keydown', (event) => {
        // Everything is selected in what is written, never in the window around the lent text.
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
            event.preventDefault();
            shown.focus();
            shown.trigger('keyboard', 'editor.action.selectAll', null);
        }
    });
    shown.applyFontInfo(node);

    return node;
}

/**
 * The blocks painted between the lines of one editor. A block keeps its element while its key
 * stays, so a text that changed is painted again in place.
 */
export function createLentZones(shown: editor.ICodeEditor, onPainted: () => void): LentZones {
    const zones = new Map<string, Zone>();
    const state: { setting: RowSetting | null } = { setting: null };

    function paint(zone: Zone): void {
        if (state.setting !== null && !zone.painted) {
            zone.node.replaceChildren(...paintRows(zone.rows, state.setting));
            zone.painted = true;

            if (shown.getOption(editor.EditorOption.wordWrap) !== 'off') {
                // Painting happens inside a render of the editor, where nothing is laid out yet.
                requestAnimationFrame(() => {
                    fit(zone);
                });
            }
        }
    }

    /** A wrapped row takes what the browser gives it, which no count of letters says exactly. */
    function fit(zone: Zone): void {
        const height = paintedHeight(zone.node);

        if (height === 0 || height === zone.delegate.heightInPx) {
            return;
        }

        zone.measured = height;
        zone.delegate.heightInPx = height;
        shown.changeViewZones((change) => {
            change.layoutZone(zone.id);
        });
        onPainted();
    }

    function placed(zone: Zone, top: number): void {
        zone.top = top > PARKED ? top : null;

        if (zone.top !== null) {
            paint(zone);
        }

        onPainted();
    }

    function add(change: editor.IViewZoneChangeAccessor, ask: LentZoneAsk): Zone {
        const node = lentNode(shown);
        const zone: Zone = {
            id: '',
            delegate: {
                afterLineNumber: ask.after,
                domNode: node,
                ordinal: ask.order,
                suppressMouseDown: false,
                onDomNodeTop: (top) => {
                    placed(zone, top);
                },
            },
            node,
            release: holdLentTone(),
            rows: [],
            signature: '',
            painted: false,
            measured: null,
            top: null,
        };

        zone.id = change.addZone(zone.delegate);
        zones.set(ask.key, zone);

        return zone;
    }

    function put(
        change: editor.IViewZoneChangeAccessor,
        ask: LentZoneAsk,
        setting: RowSetting,
    ): void {
        const zone = zones.get(ask.key) ?? add(change, ask);
        const width = shown.getLayoutInfo().contentWidth;
        const wraps = shown.getOption(editor.EditorOption.wordWrap) !== 'off';
        const signature = JSON.stringify([
            ask.rows,
            setting.column,
            setting.lineHeight,
            width,
            wraps,
        ]);

        if (zone.signature !== signature) {
            zone.rows = ask.rows;
            zone.signature = signature;
            zone.painted = false;
            zone.measured = null;
        }

        zone.delegate.afterLineNumber = ask.after;
        zone.delegate.heightInPx = zone.measured ?? heightOf(shown, ask.rows, setting);
        // Wrapped, the block stays inside the view; else it widens what scrolls, as a line does.
        zone.delegate.minWidthInPx = wraps ? 0 : widthOf(ask.rows, setting);
        zone.node.style.maxWidth = wraps ? `${String(width)}px` : '';
        zone.node.toggleAttribute('data-wrap', wraps);

        if (zone.top !== null) {
            paint(zone);
        }

        change.layoutZone(zone.id);
    }

    function drop(change: editor.IViewZoneChangeAccessor, key: string): void {
        const zone = zones.get(key);

        if (zone !== undefined) {
            zone.release();
            change.removeZone(zone.id);
            zones.delete(key);
        }
    }

    return {
        clear: () => {
            if (zones.size === 0) {
                return;
            }

            shown.changeViewZones((change) => {
                [...zones.keys()].forEach((key) => {
                    drop(change, key);
                });
            });
        },
        rowTop: (key) => {
            for (const zone of zones.values()) {
                const at = zone.rows.findIndex(
                    (row) => row.kind === 'code' && row.toggle?.key === key,
                );

                if (at !== -1 && zone.top !== null) {
                    const lineHeight = state.setting?.lineHeight ?? 0;

                    return zone.top + offsetOf(zone.node, at, lineHeight);
                }
            }

            return null;
        },
        show: (asks, setting) => {
            const kept = new Set(asks.map((ask) => ask.key));

            state.setting = setting;
            shown.changeViewZones((change) => {
                [...zones.keys()]
                    .filter((key) => !kept.has(key))
                    .forEach((key) => {
                        drop(change, key);
                    });
                asks.forEach((ask) => {
                    put(change, ask, setting);
                });
            });
        },
    };
}
