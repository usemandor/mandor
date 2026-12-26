import { useMessages } from '@mandor/i18n';
import type { InteropScope } from '@mandor/interop-core';
import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { useEffect, useRef, useState } from 'react';

import { isExportCarded, startExport } from '../lib/follow-export.js';
import { coverageOf, type ShownExport } from './useOutlineRead.js';

type ExportStartOptions = {
    chosen: ReadonlySet<string>;
    /** Which dialog this is: an answer for one that went closes nothing. */
    dialog: () => number;
    /** The format on the selector, whether or not its tree is here yet. */
    format: string;
    onClose: () => void;
    /** A tree is being read: what was asked for waits for it. */
    reading: boolean;
    /** Ask for the values of the variables instead of their names. */
    resolve: boolean;
    scope: InteropScope;
    shown: ShownExport | null;
};

type ExportStart = {
    /** The dialog is going: a write of its own is cut, and what was read for it let go of. */
    leave: () => void;
    reset: () => void;
    start: () => void;
    writing: boolean;
};

/**
 * Writes what is marked where the person says. Asked while a tree is being read it waits, and goes
 * with what is marked in the one that arrives; with nothing marked the dialog just goes. If the
 * format asked for never arrives, nothing is written in another one.
 */
export function useExportStart({
    chosen,
    dialog,
    format,
    onClose,
    reading,
    resolve,
    scope,
    shown,
}: ExportStartOptions): ExportStart {
    const fail = useFailureToast();
    const messages = useMessages('export');
    const toast = useToast();
    /** The format that was on the selector when the export was asked for. */
    const [asked, setAsked] = useState<string | null>(null);
    const going = useRef(false);
    /** A write this dialog sent and still waits for: the card's is never cut from here. */
    const own = useRef(false);

    async function write({ ask, ids, top }: ShownExport): Promise<void> {
        const marked = [...chosen].flatMap((id) => ids.get(id) ?? []);

        if (marked.length === 0) {
            onClose();

            return;
        }

        const mine = dialog();
        const request = {
            workspaceId: ask.workspaceId,
            format: ask.format,
            ...coverageOf(scope, ask),
            chosen: marked,
            ...(resolve ? { variables: 'resolve' as const } : {}),
        };

        own.current = !isExportCarded();

        const result = await startExport(() => bridge.export.write(request), {
            name: top.label,
            onCarded: () => {
                own.current = false;
                onClose();
            },
        });

        // The card took it, and says how it ends.
        if (result === null) {
            return;
        }

        own.current = false;

        if (!result.ok) {
            fail(result.error.code);

            return;
        }

        // The user closing the dialog of the system is not a save and not an error: the tree
        // stays as it was, and the decision is still theirs.
        if (result.value.path === null) {
            return;
        }

        toast.notify({ title: messages('saved'), tone: 'success' });

        if (mine === dialog()) {
            onClose();
        }
    }

    // The tree that was awaited arrives from main, not from anything done here.
    useEffect(() => {
        if (asked === null || reading || going.current || shown === null) {
            return;
        }

        const mine = dialog();
        // A format that never arrived leaves nothing to write.
        const work = shown.ask.format === asked ? write(shown) : Promise.resolve();

        going.current = true;
        fireAndForget(
            work.finally(() => {
                // The one that started over has its own to mind.
                if (mine === dialog()) {
                    going.current = false;
                    setAsked(null);
                }
            }),
        );
    });

    return {
        leave: () => {
            if (own.current) {
                own.current = false;
                fireAndForget(bridge.export.stop());
            }

            fireAndForget(bridge.export.release());
        },
        reset: () => {
            going.current = false;
            setAsked(null);
        },
        start: () => {
            setAsked(format);
        },
        writing: asked !== null,
    };
}
