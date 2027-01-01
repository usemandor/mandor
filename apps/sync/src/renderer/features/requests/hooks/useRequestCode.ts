import { useMessages } from '@mandor/i18n';
import { REQUEST_ITEM_KIND, snippetTargetsOf, type SnippetTarget } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useToast } from '@mandor/ui';
import { useState } from 'react';
import { useStore } from 'zustand';

import { requestsStore } from '../requests-store.js';
import { useRequestSnippet, type SnippetState } from './useRequestSnippet.js';

/** The dialog of the code is view state: the language picked, null until one is. */
type CodeDialog = { open: boolean; picked: SnippetTarget | null };

export type RequestCode = {
    onCopy: () => void;
    onOpenChange: (open: boolean) => void;
    onTargetChange: (target: SnippetTarget) => void;
    open: boolean;
    snippet: SnippetState | null;
    target: SnippetTarget;
    /** The languages this kind of request can be written in. */
    targets: readonly SnippetTarget[];
};

/** The language picked while this request offers it, and its first one otherwise. */
function targetIn(
    targets: ReturnType<typeof snippetTargetsOf>,
    picked: SnippetTarget | null,
): SnippetTarget {
    return targets.find((target) => target === picked) ?? targets[0];
}

/**
 * Everything the code of a request needs to be shown: whether the dialog is open, the language
 * it is in, the code asked of main for both and a copy that says whether it reached the
 * clipboard. `show` is what opens it.
 */
export function useRequestCode(resource: string): { dialog: RequestCode; show: () => void } {
    const labels = useMessages('requests');
    const toast = useToast();
    const [state, setState] = useState<CodeDialog>({ open: false, picked: null });
    const kind = useStore(requestsStore, ({ requests }) => requests[resource]?.kind);
    const targets = snippetTargetsOf(kind ?? REQUEST_ITEM_KIND);
    const target = targetIn(targets, state.picked);
    const snippet = useRequestSnippet({ open: state.open, resource, target });

    return {
        dialog: {
            onCopy: () => {
                if (snippet?.state !== 'ready') {
                    return;
                }

                fireAndForget(
                    navigator.clipboard.writeText(snippet.code).then(
                        () => {
                            toast.notify({ title: labels('codeCopied'), tone: 'success' });
                        },
                        () => {
                            toast.notify({ title: labels('codeCopyFailed'), tone: 'error' });
                        },
                    ),
                );
            },
            onOpenChange: (open) => {
                setState((current) => ({ ...current, open }));
            },
            onTargetChange: (picked) => {
                setState((current) => ({ ...current, picked }));
            },
            open: state.open,
            snippet,
            target,
            targets,
        },
        show: () => {
            setState((current) => ({ ...current, open: true }));
        },
    };
}
