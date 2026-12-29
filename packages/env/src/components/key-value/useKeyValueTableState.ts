import type { Environment, Variable } from '@mandor/schema';
import { useRemembered } from '@mandor/ui';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { nextLineId } from '../../lib/entry-line.js';
import type { FileChoices } from '../../lib/file-choices.js';
import type { ScriptValuesPlace } from '../../lib/script-variables.js';

import {
    filledKeyValueLines,
    moveKeyValueLine,
    patchOf,
    type KeyValueAutoLine,
    type KeyValueColumns,
    type KeyValueLine,
} from './key-value-line.js';
import type { KeyValueTableContextValue } from './key-value-context.js';
import { focusCellOf, walkGrid } from './key-value-walk.js';
import { useKeyValueArrival, type KeyValuePlace } from './useKeyValueArrival.js';
import { useKeyValueBulk } from './useKeyValueBulk.js';
import { useKeyValueStack } from './useKeyValueStack.js';

function NEVER_INVALID(): boolean {
    return false;
}

/** What a table of pairs is handed: its lines, the ways they change, and the extras it may carry. */
export type KeyValueTableOptions = {
    /** Where this table stands, for the tables somebody can be taken to one row of. */
    arrival?: KeyValuePlace | undefined;
    /** The rows the app adds by itself, read but never edited; hidden until asked for. */
    autoLines?: readonly KeyValueAutoLine[] | undefined;
    /** Whether the toolbar carries the bulk text; a table whose lines are one truth says no. */
    bulkEdit?: boolean | undefined;
    /** Whether each line carries the switch that says it goes out; a list that sends nothing says no. */
    checkable?: boolean | undefined;
    /** The columns in force; the key is the one the table never takes away. */
    columns: KeyValueColumns;
    /** Whether the toolbar carries the menu that turns columns on and off. */
    columnMenu?: boolean | undefined;
    environment: Environment | undefined;
    /** Where the files of a multipart part are chosen; without it their value is text. */
    files?: FileChoices | undefined;
    /**
     * Whether the keys come from somewhere else: no empty row, and no key is written, switched,
     * moved or removed. The columns stay where a table of the same pairs has them.
     */
    fixedKeys?: boolean | undefined;
    /** Whether the lines are HTTP headers: the space at the edges of names and values is no part
     * of them. */
    headers?: boolean | undefined;
    /** Whether a line's key stops its list from being kept; such a key wears the error line. */
    keyInvalid?: ((line: KeyValueLine) => boolean) | undefined;
    /** The names the key cell suggests while it is being written. */
    keySuggestions?: readonly string[] | undefined;
    lines: readonly KeyValueLine[];
    /** Whether the lines are the parts of a multipart body: each one a text or a file, and typed. */
    multipart?: boolean | undefined;
    /** The owner of the auto rows hears the way in of one of them. */
    onAutoFollow?: ((id: string) => void) | undefined;
    onColumnsChange: (columns: KeyValueColumns) => void;
    onLinesChange: (lines: readonly KeyValueLine[]) => void;
    /** The variables the fields may declare from their popover; the owner writes them. */
    onVariablesChange: (variables: readonly Variable[]) => void;
    /** Where scripts set values over these rows, for a table of the variables they may override. */
    scriptPlace?: ScriptValuesPlace | undefined;
    /** Whether the rows may carry a secret value that the row itself unmasks. */
    secretable?: boolean | undefined;
    /** Whether rows carry a type at all. Without it, no row offers the type panel. */
    typed: boolean;
    /** Whether the value speaks variables; a table of literal values says no. */
    variables?: boolean | undefined;
};

/**
 * Fills a line once a dialog has answered: it writes over the lines of that moment, not over the
 * ones the cell was drawn with when it asked.
 */
function useFillLine(
    lines: readonly KeyValueLine[],
    onLinesChange: (lines: readonly KeyValueLine[]) => void,
): KeyValueTableContextValue['fillLine'] {
    const latest = useRef({ lines, onLinesChange });

    useLayoutEffect(() => {
        latest.current = { lines, onLinesChange };
    });

    return (id, parts) => {
        latest.current.onLinesChange(filledKeyValueLines(latest.current.lines, id, parts));
    };
}

/**
 * Everything the table keeps while it stands: the lines and the ways they change, the bulk
 * text, the drag, the cell the walk lands on, and whether the rows the app adds are being
 * read. One object the rows read. `title` tells its table apart from the others of a tab, which
 * keeps the bulk text and the rows asked for while another tab covers it.
 */
export function useKeyValueTableState(options: KeyValueTableOptions, title = '') {
    const { lines, onLinesChange } = options;
    const rootRef = useRef<HTMLDivElement>(null);
    const fillLine = useFillLine(lines, onLinesChange);
    const rowsRef = useRef<HTMLTableSectionElement>(null);
    const [autoShown, setAutoShown] = useRemembered(`auto-rows:${title}`, false);
    const { bulk, bulkDraft, changeBulk, toggleBulk } = useKeyValueBulk(
        lines,
        title,
        onLinesChange,
        options,
    );
    const [dragId, setDragId] = useState<string | undefined>(undefined);
    /** The cell of a line just spawned or walked to, focused once its row is drawn. */
    const focusCell = useRef<{ cell: string; id: string } | null>(null);
    const [reachedId, setReachedId] = useState<string | undefined>(undefined);
    const { gridColumns, stacked } = useKeyValueStack(rootRef, options.columns);

    useKeyValueArrival({
        arrival: options.arrival,
        columns: options.columns,
        lines,
        onColumnsChange: options.onColumnsChange,
        rootRef,
        setReachedId,
    });

    function reachLine(index: number, cell: string): boolean {
        const line = lines[index];

        if (line === undefined) {
            return false;
        }

        focusCell.current = { cell, id: line.id };
        setReachedId(line.id);

        return true;
    }

    // Every draw may be the one that brings the spawned row, whenever its owner writes it.
    useEffect(() => {
        const wanted = focusCell.current;

        if (wanted === null) {
            return;
        }

        const selector = `[data-kv-row="${wanted.id}"] [data-kv-cell="${wanted.cell}"]`;
        const found = rootRef.current?.querySelector<HTMLElement>(selector) ?? null;

        if (found === null) {
            return;
        }

        focusCell.current = null;
        focusCellOf(found);
    });

    const context: KeyValueTableContextValue = {
        ...options,
        bulkEdit: options.bulkEdit ?? true,
        checkable: options.checkable ?? true,
        columnMenu: options.columnMenu ?? true,
        fixedKeys: options.fixedKeys ?? false,
        keyInvalid: options.keyInvalid ?? NEVER_INVALID,
        multipart: options.multipart ?? false,
        secretable: options.secretable ?? false,
        variables: options.variables ?? true,
        autoShown,
        bulk,
        dragId,
        fillLine,
        editLine: (id, part) => {
            onLinesChange(lines.map((line) => (line.id === id ? { ...line, ...part } : line)));
        },
        moveLine: (id, toIndex) => {
            onLinesChange(moveKeyValueLine(lines, id, toIndex));
        },
        onToggleAuto: () => {
            setAutoShown(!autoShown);
        },
        onToggleBulk: toggleBulk,
        removeLine: (id) => {
            onLinesChange(lines.filter((line) => line.id !== id));
        },
        reachedId,
        rowsRef,
        setDragId,
        stacked,
        spawnLine: (cell, value, part) => {
            const id = nextLineId(lines);

            onLinesChange([
                ...lines,
                { disabled: false, id, name: '', value: '', ...part, ...patchOf(cell, value) },
            ]);
            focusCell.current = { cell, id };
        },
        walk: (event) => {
            walkGrid(event, reachLine);
        },
    };

    return {
        bulkDraft,
        changeBulk,
        context,
        gridColumns,
        rootRef,
        rowsRef,
    };
}
