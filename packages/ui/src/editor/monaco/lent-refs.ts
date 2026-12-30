import {
    editor,
    KeyCode,
    type IDisposable,
    type IKeyboardEvent,
} from 'monaco-editor/editor/editor.api.js';

import type { EditorLent } from '../editor-lent.js';
import { indentUnit, lentPlaces, type LentPlace } from '../lent-places.js';
import type { LentToggle } from '../lent-rows.js';
import { createLentArrows, type LentArrows } from './lent-arrows.js';
import {
    BETWEEN_KEYS,
    lentArrowsOf,
    lentContext,
    lentDecorations,
    zoneAsks,
    type LentState,
} from './lent-draw.js';
import { watchFind } from './lent-find.js';
import type { RowSetting } from './lent-row-view.js';
import { writtenOf } from './lent-written.js';
import { createLentZones } from './lent-zones.js';

function isMeasured(font: unknown): font is { spaceWidth: number } {
    return typeof font === 'object' && font !== null && 'spaceWidth' in font;
}

/** The width of one column of the code type; the package leaves what it measured untyped. */
function columnWidth(shown: editor.ICodeEditor): number {
    const font: unknown = shown.getOption(editor.EditorOption.fontInfo);

    return isMeasured(font) ? font.spaceWidth : 0;
}

/** What the folding keys of the editor do on a line that calls: VS Code's, for what is lent. */
const FOLDING_KEYS: ReadonlyMap<KeyCode, boolean> = new Map([
    [KeyCode.BracketLeft, false],
    [KeyCode.BracketRight, true],
]);

function foldingAsk(event: IKeyboardEvent): boolean | undefined {
    const chord = (event.ctrlKey && event.shiftKey) || (event.metaKey && event.altKey);

    return chord ? FOLDING_KEYS.get(event.keyCode) : undefined;
}

/**
 * Shows under each call of a document the text kept under its name, opened and closed from the
 * margin. None of it is part of the text, and a document that calls nothing gets nothing.
 */
export function paintLent(
    shown: editor.IStandaloneCodeEditor,
    lent: EditorLent,
    state: LentState,
): IDisposable {
    const cuts = shown.createDecorationsCollection();
    const held: {
        places: LentPlace[];
        written: string;
        arrows: LentArrows | null;
        anchor: boolean;
    } = { places: [], written: '', arrows: null, anchor: false };
    const zones = createLentZones(shown, () => {
        held.arrows?.place();
    });
    const find = watchFind(shown, () => {
        follow();
    });

    function tabSize(): number {
        return shown.getModel()?.getOptions().tabSize ?? 2;
    }

    function context() {
        return lentContext(lent, state, indentUnit(shown.getValue(), tabSize()));
    }

    function setting(): RowSetting {
        return {
            column: columnWidth(shown),
            lineHeight: shown.getOption(editor.EditorOption.lineHeight),
            labels: lent.labels,
            onMore: (key) => {
                state.all.add(key);
                draw();
            },
            onOpen: lent.onOpen,
        };
    }

    function toggle({ key, open }: LentToggle): void {
        key.split(BETWEEN_KEYS).forEach((each) => {
            state.open.set(each, !open);
        });
        draw();
    }

    function clear(): void {
        cuts.clear();
        zones.clear();
        held.arrows?.set([]);
    }

    function draw(): void {
        const model = shown.getModel();
        const { places } = held;

        if (model === null || places.length === 0) {
            clear();

            return;
        }

        const rows = context();
        const written = writtenOf(shown, places, find);
        const asks = zoneAsks(model.getValue(), places, written, rows);

        held.written = [...written].map((place) => place.key).join(BETWEEN_KEYS);
        held.arrows ??= createLentArrows(shown, lent.labels, toggle);
        zones.show(asks, setting());
        cuts.set(lentDecorations(model, places, written, rows));
        held.arrows.set(lentArrowsOf(shown, { asks, context: rows, places, zones }));
    }

    /** Reads the calls of the text again, then draws. */
    function read(): void {
        const model = shown.getModel();
        const text = model?.getValue() ?? '';
        // Nothing calls in a text without the word, and it is not even parsed.
        const calls = text.includes('$ref') ? lent.callsOf(text) : [];
        const callable = calls.filter((call) => call.warning === undefined);

        held.places = lentPlaces(text, callable, tabSize());
        draw();
    }

    /** Draws again only when the caret went onto a split line or off it. */
    function follow(): void {
        const written = [...writtenOf(shown, held.places, find)].map((place) => place.key);

        if (written.join(BETWEEN_KEYS) !== held.written) {
            draw();
        }
    }

    /** A change nobody here made never moves the line being read. */
    function refreshInPlace(): void {
        if (!shown.getValue().includes('$ref')) {
            return;
        }

        const line = shown.getVisibleRanges()[0]?.startLineNumber ?? 1;
        const offset = shown.getTopForLineNumber(line) - shown.getScrollTop();

        read();
        shown.setScrollTop(shown.getTopForLineNumber(line) - offset);
    }

    /** Opens or closes the calls of the caret's line; opening them again shows them whole. */
    function fold(open: boolean): boolean {
        const line = shown.getPosition()?.lineNumber;
        const here = held.places.filter((place) => place.line === line || place.arrowLine === line);
        const rows = context();
        const turned = here.filter((place) => rows.isOpen(place.key, place.whole) !== open);
        const cut = open ? here.filter((place) => !state.all.has(place.key)) : [];

        if (turned.length === 0 && cut.length === 0) {
            return false;
        }

        turned.forEach((place) => {
            state.open.set(place.key, open);
        });
        (turned.length === 0 ? cut : []).forEach((place) => {
            state.all.add(place.key);
        });
        draw();

        return true;
    }

    function onKey(event: IKeyboardEvent): void {
        const open = foldingAsk(event);

        if (open === undefined || !fold(open)) {
            return;
        }

        event.preventDefault();
        event.stopPropagation();
    }

    const place = (): void => {
        held.arrows?.place();
    };

    const listeners: IDisposable[] = [
        shown.onDidChangeModelContent(read),
        shown.onDidChangeModel(read),
        shown.onDidChangeCursorSelection(follow),
        shown.onDidFocusEditorText(follow),
        shown.onDidBlurEditorText(follow),
        shown.onDidLayoutChange(draw),
        shown.onDidChangeConfiguration(draw),
        shown.onDidScrollChange(place),
        shown.onDidContentSizeChange(place),
        shown.onDidChangeHiddenAreas(place),
        shown.onKeyDown(onKey),
        find,
    ];
    const unwatch = lent.watch(refreshInPlace);

    read();

    return {
        dispose: () => {
            unwatch();
            listeners.forEach((listener) => {
                listener.dispose();
            });
            clear();
            held.arrows?.dispose();
        },
    };
}
