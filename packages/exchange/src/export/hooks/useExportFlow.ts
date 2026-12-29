import type { InteropScope, AbsentModel } from '@mandor/interop-core';
import { useShellStore } from '@mandor/shell';
import { useMemo, useState } from 'react';

import { pickableIds, type ChoiceNode } from '../../choice/lib/choice-state.js';
import type { ExportChoices } from '../components/dialog/ExportFormatMenu.js';
import { useExportMarks } from './useExportMarks.js';
import { useExportStart } from './useExportStart.js';
import { useOutlineRead } from './useOutlineRead.js';

type ExportFlowOptions = {
    /** The formats this app writes, the first one chosen: main registered them, main answers. */
    formats: ExportChoices;
    /** What the dialog covers: the whole workspace, or the one collection `load` is given. */
    scope: InteropScope;
};

/** The flow of one export dialog, as the dialog draws it. */
export type ExportFlow = {
    choose: (chosen: ReadonlySet<string>) => void;
    chosen: ReadonlySet<string>;
    close: () => void;
    /** The id of the format being asked for. */
    format: string;
    /** The dialog is gone, whatever took it. */
    leave: () => void;
    /** Reads what would leave; the collection is the route a collection door was opened on. */
    load: (collection?: string) => Promise<void>;
    /** The models the document would call and the workspace does not have. */
    missing: readonly AbsentModel[];
    missingResponses: readonly AbsentModel[];
    reading: boolean;
    /** Whether each `{{name}}` leaves as its value instead of as it is written. */
    resolve: boolean;
    save: () => void;
    /** Another format leaves other things out, so choosing it reads the outline again. */
    setFormat: (format: string) => Promise<void>;
    setResolve: (resolve: boolean) => void;
    /** The line that holds everything that may leave. */
    top: ChoiceNode;
    /** The export was asked for and has not ended. */
    writing: boolean;
};

const NOTHING_SHOWN: ChoiceNode = { children: [], icon: null, id: '', label: '', reason: '' };

const NONE_MISSING: readonly AbsentModel[] = [];

/**
 * The whole flow of one export dialog: ask main for the outline of the open workspace, or of one
 * of its collections, let the user unmark what stays, and write what is left where the user says.
 * The dialog draws; this decides.
 */
export function useExportFlow(
    onClose: () => void,
    { formats, scope }: ExportFlowOptions,
): ExportFlow {
    const activeWorkspaceId = useShellStore((state) => state.activeWorkspaceId);
    const marks = useExportMarks();
    const [resolve, setResolve] = useState(false);
    const outline = useOutlineRead({
        formats,
        onClose,
        onRead: (tree) => {
            marks.offer(tree.startsOut);
        },
        scope,
    });
    const top = outline.shown?.top ?? NOTHING_SHOWN;
    const chosen = useMemo(
        () => new Set(pickableIds(top).filter((id) => !marks.out.has(id))),
        [marks.out, top],
    );

    // However the dialog goes, what was read for it is not kept: it is as long as the workspace.
    function shut(): void {
        outline.reset();
        onClose();
    }

    const start = useExportStart({
        chosen,
        dialog: outline.dialog,
        format: outline.format,
        onClose: shut,
        reading: outline.reading,
        resolve,
        scope,
        shown: outline.shown,
    });

    return {
        choose: (next) => {
            marks.mark(top, next);
        },
        chosen,
        close: shut,
        format: outline.format,
        leave: start.leave,
        load: async (collection) => {
            outline.reset();
            marks.reset();
            start.reset();
            setResolve(false);

            if (activeWorkspaceId === null) {
                return;
            }

            await outline.read({
                collection,
                format: outline.format,
                workspaceId: activeWorkspaceId,
            });
        },
        missing: outline.shown?.missing ?? NONE_MISSING,
        missingResponses: outline.shown?.missingResponses ?? NONE_MISSING,
        reading: outline.reading,
        resolve,
        save: start.start,
        setFormat: async (format) => {
            const asked = outline.asked();

            if (asked !== null) {
                await outline.read({ ...asked, format });
            }
        },
        setResolve,
        top,
        writing: start.writing,
    };
}
