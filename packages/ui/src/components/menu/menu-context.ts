import { createContext, useContext, useRef } from 'react';

/** What a menu tells the lines it holds, and how a line hands it the command it was chosen for. */
type MenuContextValue = {
    /** Whether the lines may carry the mark of the chosen one. */
    checkable: boolean;
    /** Keeps the command of the line chosen, to run as the menu closes. */
    choose: (command: () => void) => void;
};

export const MenuContext = createContext<MenuContextValue>({
    checkable: false,
    choose: (command) => {
        command();
    },
});

/** Reads what the menu around this line promised. */
export function useMenuContext(): MenuContextValue {
    return useContext(MenuContext);
}

/**
 * The command of the line chosen, held by the menu until it closes: the line runs as the menu
 * closes, never while it is still open. An open menu holds the focus inside it, so a field that a
 * line opens —the name of a row to rename— would lose the focus the moment it took it, and a
 * field that loses the focus commits what it holds.
 */
export function useChosenCommand(): { choose: MenuContextValue['choose']; run: () => void } {
    const chosen = useRef<(() => void) | null>(null);

    return {
        choose: (command) => {
            chosen.current = command;
        },
        run: () => {
            const command = chosen.current;

            chosen.current = null;
            command?.();
        },
    };
}
