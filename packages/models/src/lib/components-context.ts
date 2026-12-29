import { createContext } from 'react';

/** What the section of components is given by the app; a section of models alone has none. */
export type Components = {
    /** The classes the code of a response is painted with, by its status. */
    statusTone: (status: string) => string;
};

export const ComponentsContext = createContext<Components | null>(null);
