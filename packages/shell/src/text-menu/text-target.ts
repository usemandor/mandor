import type { TextCommand } from '@mandor/ipc';
import { editorSurfaceAt } from '@mandor/ui';

export type Point = { x: number; y: number };

/** What the menu of a text offers over one place of the window, and how it gets the place ready. */
export type TextTarget = {
    commands: readonly TextCommand[];
    /** Puts the focus on the text; a pointer outside the selection takes the cursor with it. */
    take: (point: Point | null) => void;
    /** Set where the window selects itself: an editor's input holds only a few of its lines. */
    selectAll?: (() => void) | undefined;
};

/** The inputs of an editor are not fields: the editor around them answers for the whole text. */
const FIELDS =
    'input, textarea:not(.inputarea):not(.ime-text-area), [contenteditable]:not([contenteditable="false"])';
const TEXT_TYPES: ReadonlySet<string> = new Set([
    'email',
    'number',
    'password',
    'search',
    'tel',
    'text',
    'url',
]);

const COMMANDS: readonly TextCommand[] = ['cut', 'copy', 'paste', 'selectAll'];
const WRITES: ReadonlySet<TextCommand> = new Set(['cut', 'paste']);
const TAKES_OUT: ReadonlySet<TextCommand> = new Set(['cut', 'copy']);

/** A text that is only read takes nothing in; a password gives nothing out. */
function offered(readOnly: boolean, secret: boolean): readonly TextCommand[] {
    return COMMANDS.filter((command) => {
        return !(readOnly && WRITES.has(command)) && !(secret && TAKES_OUT.has(command));
    });
}

function typed(field: HTMLElement): boolean {
    return !(field instanceof HTMLInputElement) || TEXT_TYPES.has(field.type);
}

function fieldTarget(field: HTMLElement): TextTarget {
    const readOnly = field.matches('input[readonly], textarea[readonly], [aria-readonly="true"]');
    const secret = field instanceof HTMLInputElement && field.type === 'password';

    return {
        commands: offered(readOnly, secret),
        take: () => {
            field.focus();
        },
    };
}

function editorTarget(element: Element): TextTarget | null {
    const surface = element.closest('.find-widget') === null ? editorSurfaceAt(element) : null;

    if (surface === null) {
        return null;
    }

    return {
        commands: offered(surface.readOnly, false),
        take: (point) => {
            surface.focus();

            if (point !== null) {
                surface.moveCaretTo(point);
            }
        },
        selectAll: surface.selectAll,
    };
}

/** The field or editor under an element, or nothing where there is no text to work on. */
export function fieldTargetAt(element: Element): TextTarget | null {
    const field = element.closest<HTMLElement>(FIELDS);

    if (field === null) {
        return editorTarget(element);
    }

    if (field.matches(':disabled') || !typed(field)) {
        return null;
    }

    return fieldTarget(field);
}

function covers(selection: Selection, { x, y }: Point): boolean {
    const boxes = Array.from(selection.getRangeAt(0).getClientRects());

    return boxes.some(({ left, right, top, bottom }) => {
        return x >= left && x <= right && y >= top && y <= bottom;
    });
}

/** The text selected outside any field, which can only be copied; a pointer has to be on it. */
export function selectionTargetAt(point: Point | null): TextTarget | null {
    const selection = window.getSelection();

    if (selection === null || selection.isCollapsed || selection.toString() === '') {
        return null;
    }

    if (point !== null && !covers(selection, point)) {
        return null;
    }

    return { commands: ['copy'], take: () => undefined };
}
