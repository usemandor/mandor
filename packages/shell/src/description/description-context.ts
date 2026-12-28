import { createContext, use } from 'react';

/**
 * A markdown text a feature has drawn by whoever writes markdown: the feature that owns it gives
 * what it says and takes what is typed, without importing the editor of another.
 */
export type Description = {
    /** The name of the editor, for whoever reads the window aloud. */
    label: string;
    /** What the text is of, so the same one opened twice is one text and one undo. */
    modelKey: string;
    onChange: (text: string) => void;
    value: string;
};

export const DescriptionContext = createContext<Description | null>(null);

/** The description to draw where this is written, if the one around gives one. */
export function useGivenDescription(): Description | null {
    return use(DescriptionContext);
}
