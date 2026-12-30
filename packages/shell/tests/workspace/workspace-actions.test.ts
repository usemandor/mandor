import { describe, expect, it, vi } from 'vitest';

import { initialShellData, type ShellData } from '../../src/shell-data.js';
import { initialLayout } from '../../src/ui.slice.js';
import { workspaceSwitchActionsFor } from '../../src/workspace/workspace-actions.js';

/** The actions over a state of their own, and how many times they asked to write it down. */
function over(initial: Partial<ShellData>) {
    let state: ShellData = { ...initialShellData(), ...initial };
    const persist = vi.fn();
    const actions = workspaceSwitchActionsFor(
        () => state,
        (partial) => {
            state = { ...state, ...partial };
        },
        persist,
    );

    return { actions, persist, read: () => state };
}

describe('the actions of a workspace', () => {
    it('forgets the arrangement of a workspace that is gone and writes it down', () => {
        const { actions, persist, read } = over({
            parked: { billing: { ...initialLayout(), closedTabs: [] } },
        });

        actions.forgetWorkspace('billing');

        expect(read().parked).toEqual({});
        expect(persist).toHaveBeenCalledOnce();
    });

    it('forgets the folders left open in a workspace that is gone', () => {
        const openFolders = { billing: { docs: ['guides'] }, payments: { docs: ['api'] } };
        const { actions, persist, read } = over({ openFolders });

        actions.forgetWorkspace('billing');

        expect(read().openFolders).toEqual({ payments: { docs: ['api'] } });
        expect(persist).toHaveBeenCalledOnce();
    });

    it('writes nothing for a workspace it kept nothing of, or the one it is in', () => {
        const { actions, persist } = over({ activeWorkspaceId: 'payments' });

        actions.forgetWorkspace('billing');
        actions.setActiveWorkspace('payments');

        expect(persist).not.toHaveBeenCalled();
    });

    it('enters another workspace and writes it down', () => {
        const { actions, persist, read } = over({ activeWorkspaceId: 'payments' });

        actions.setActiveWorkspace('billing');

        expect(read().activeWorkspaceId).toBe('billing');
        expect(persist).toHaveBeenCalledOnce();
    });
});
