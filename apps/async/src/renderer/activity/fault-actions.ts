import { createContext } from 'react';

/** What the timeline can do for its connection, given by the connection the timeline belongs to. */
export type FaultActions = {
    /** Opens the connection; absent while it is open or on its way. */
    connect?: (() => void) | undefined;
    /** Opens the socket again past its scripts: the way out of one that kept it shut. */
    connectWithoutScripts: () => void;
};

/** None outside a connection: the detail of a fault then only tells what happened. */
export const FaultActionsContext = createContext<FaultActions | null>(null);
