import { useState, type DragEvent } from 'react';

type DropHandlers = {
    onDragLeave?: (event: DragEvent<HTMLElement>) => void;
    onDragOver?: (event: DragEvent<HTMLElement>) => void;
    onDrop?: (event: DragEvent<HTMLElement>) => void;
};

/** Whether what is being dragged over holds files, and not the text or the row of a list. */
function carriesFiles(event: DragEvent<HTMLElement>): boolean {
    return event.dataTransfer.types.includes('Files');
}

/**
 * Lets a surface take the files dropped on it: the handlers to spread on it, and whether files
 * are over it. Without a listener it takes nothing.
 */
export function useFilesDrop(onDrop: ((files: File[]) => void) | undefined): {
    dropping: boolean;
    handlers: DropHandlers;
} {
    const [dropping, setDropping] = useState(false);

    if (onDrop === undefined) {
        return { dropping: false, handlers: {} };
    }

    return {
        dropping,
        handlers: {
            onDragOver: (event) => {
                if (carriesFiles(event)) {
                    event.preventDefault();
                    setDropping(true);
                }
            },
            // Moving from the surface to something it holds leaves it for nobody.
            onDragLeave: (event) => {
                const into = event.relatedTarget;

                if (!(into instanceof Node) || !event.currentTarget.contains(into)) {
                    setDropping(false);
                }
            },
            onDrop: (event) => {
                setDropping(false);

                if (carriesFiles(event)) {
                    event.preventDefault();
                    onDrop(Array.from(event.dataTransfer.files));
                }
            },
        },
    };
}
