import { createContext } from 'react';

/** What the rows of a drawn file need to know of the file they belong to. */
export type ConflictFileScope = {
    id: string;
    /** Who made the incoming side; empty when nobody knows. */
    theirs: string;
    /** Asks for the focus to land on the first control of a row once it is drawn. */
    focusRow: (key: string) => void;
};

export const ConflictFileContext = createContext<ConflictFileScope | null>(null);
