import { useCallback, useState } from 'react';

type CutText = {
    cut: boolean;
    /** For the node that truncates. Key it by its text, so a new one is measured again. */
    ref: (node: HTMLElement | null) => void;
};

/** Whether the box of a node cuts its text, measured as the node is attached. */
export function useCutText(): CutText {
    const [cut, setCut] = useState(false);
    const ref = useCallback((node: HTMLElement | null) => {
        if (node !== null) {
            setCut(node.scrollWidth > node.clientWidth);
        }
    }, []);

    return { cut, ref };
}
