import { createContext } from 'react';

type RowPointer = {
    /** The entry the row draws, so the list can tell which row is under the pointer. */
    entryId: string | undefined;
    /** Whether that row is this one: only then are its tooltips worth mounting. */
    pointed: boolean;
};

export const RowPointerContext = createContext<RowPointer>({
    entryId: undefined,
    pointed: false,
});
