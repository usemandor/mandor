import { useKeepTab, useResourceSection } from '@mandor/shell';

type SheetMode = {
    writing: boolean;
    /** Said on every change: the sheet stays being written, and its tab stays. */
    keep: () => void;
    toggle: () => void;
};

/**
 * Whether the sheet of an item is being written, remembered while its tab lives. An item with
 * nothing in it opens that way, since there is nothing to read; its first change fixes it.
 */
export function useSheetMode(resource: string, blank: boolean): SheetMode {
    const [mode, choose] = useResourceSection(resource, blank ? 'write' : 'read', 'sheet-mode');
    const keepTab = useKeepTab();
    const writing = mode === 'write';

    return {
        writing,
        keep: () => {
            keepTab();
            choose('write');
        },
        toggle: () => {
            choose(writing ? 'read' : 'write');
        },
    };
}
