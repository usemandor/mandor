import { useMessages } from '@mandor/i18n';
import type { InteropScope, AbsentModel } from '@mandor/interop-core';
import { bridge, settlePendingWrites, useFailureToast } from '@mandor/shell';
import { useRef, useState } from 'react';

import type { ExportChoices } from '../components/dialog/ExportFormatMenu.js';
import { exportTree, type OfferedTree } from '../lib/export-tree.js';

/** What the dialog asks main for: of which workspace, in which format, and which collection. */
export type ExportAsk = {
    collection: string | undefined;
    format: string;
    workspaceId: string;
};

/** A tree on screen, what it was asked with, which the write asks too, and what it will miss. */
export type ShownExport = OfferedTree & {
    ask: ExportAsk;
    missing: readonly AbsentModel[];
    missingResponses: readonly AbsentModel[];
};

type OutlineReadOptions = {
    formats: ExportChoices;
    onClose: () => void;
    onRead: (tree: OfferedTree) => void;
    scope: InteropScope;
};

/** The part of a request that says what it covers; a workspace names no collection. */
export function coverageOf(scope: InteropScope, { collection }: ExportAsk) {
    return collection === undefined ? { scope } : { scope, collection };
}

/** The names what leaves calls and nobody has; the outline says none when all are there. */
function calledAndMissing(outline: {
    missingModels?: AbsentModel[] | undefined;
    missingResponses?: AbsentModel[] | undefined;
}) {
    return {
        missing: outline.missingModels ?? [],
        missingResponses: outline.missingResponses ?? [],
    };
}

/**
 * Reads what would leave. The last request wins: an answer that arrives after another was asked,
 * or after the dialog went, is dropped. A first read that fails leaves nothing to show and closes;
 * a later one leaves the tree and its format as they were.
 */
export function useOutlineRead({ formats, onClose, onRead, scope }: OutlineReadOptions) {
    const messages = useMessages('export');
    const fail = useFailureToast();
    const [format, setFormat] = useState<string>(formats[0].id);
    const [pending, setPending] = useState<ExportAsk | null>(null);
    const [shown, setShown] = useState<ShownExport | null>(null);
    const asked = useRef<ExportAsk | null>(null);
    // Counts the requests: what was asked before the last one is nobody's.
    const turn = useRef(0);
    const dialog = useRef(0);
    const drawn = useRef(false);

    const read = async (ask: ExportAsk): Promise<void> => {
        const mine = ++turn.current;

        asked.current = ask;
        setPending(ask);
        // What is still waiting for its pause goes to disk first, or it is left out of the file.
        await settlePendingWrites();

        const { format, workspaceId } = ask;
        const result = await bridge.export.outline({
            workspaceId,
            format,
            ...coverageOf(scope, ask),
        });

        if (mine !== turn.current) {
            return;
        }

        setPending(null);

        if (!result.ok) {
            fail(result.error.code);

            if (!drawn.current) {
                onClose();
            }

            return;
        }

        const label = formats.find(({ id }) => id === ask.format)?.label ?? ask.format;
        const tree = exportTree(result.value.nodes, {
            lossWords: (loss) => messages(`loss.${loss}`, { format: label }),
            name: result.value.name,
            scope,
            words: {
                connections: messages('beside.connections'),
                docs: messages('beside.docs'),
                environments: messages('beside.environments'),
                servers: messages('beside.servers'),
                settings: messages('settings'),
            },
        });

        drawn.current = true;
        setFormat(ask.format);
        setShown({ ...tree, ask, ...calledAndMissing(result.value) });
        onRead(tree);
    };

    return {
        /** What was asked last, whether or not it was answered. */
        asked: () => asked.current,
        /** The format asked for, or the last that was read. */
        format: pending?.format ?? format,
        read,
        reading: pending !== null,
        /** Which dialog this is: it changes when one starts over, not when its format does. */
        dialog: () => dialog.current,
        /** The dialog starts over: nothing of the one before is shown or awaited. */
        reset: () => {
            turn.current += 1;
            dialog.current += 1;
            drawn.current = false;
            setPending(null);
            setShown(null);
        },
        shown,
    };
}
