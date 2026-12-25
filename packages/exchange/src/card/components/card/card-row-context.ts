import { createContext } from 'react';

/** Where a row stands in the list of its card, as the list tells it. */
export type CardRowPlace = {
    /** How many the list has, drawn or not. */
    count: number;
    index: number;
    measure: (node: Element | null) => void;
    /** How far from the top of the list it stands. */
    start: number;
};

export const CardRowContext = createContext<CardRowPlace>({
    count: 0,
    index: 0,
    measure: () => undefined,
    start: 0,
});
