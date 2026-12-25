import { MessagesProvider } from '@mandor/i18n';
import { createEnvironment, type Environment } from '@mandor/schema';
import { shellStore } from '@mandor/shell';
import { TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { envStore } from '../src/env-store.js';
import { EnvironmentSelect } from '../src/index.js';

const local = createEnvironment({ id: 'local', name: 'Local' });
const staging = createEnvironment({ id: 'staging', name: 'Staging' });

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider delayDuration={0}>{children}</TooltipProvider>
        </MessagesProvider>
    );
}

/** The window has Staging chosen; `value` is what the connection pinned. */
function draw(value: string | null, options: readonly Environment[] = [local, staging]) {
    const onChange = vi.fn();

    render(<EnvironmentSelect onChange={onChange} options={options} value={value} />, {
        wrapper: Wrapper,
    });

    return onChange;
}

function open(name: string): void {
    fireEvent.pointerDown(screen.getByRole('button', { name }), { button: 0, ctrlKey: false });
}

function focus(name: string): HTMLElement {
    const trigger = screen.getByRole('button', { name });

    act(() => {
        trigger.focus();
    });

    return trigger;
}

function windowChooses(environmentId: string | undefined): void {
    envStore.setState({
        activeEnvironmentIds: environmentId === undefined ? {} : { acme: environmentId },
        environments: [local, staging],
    });
}

beforeEach(() => {
    shellStore.setState({ activeWorkspaceId: 'acme' });
    windowChooses(staging.id);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    envStore.getState().reset();
    shellStore.getState().reset();
});

describe('the environment of a connection that follows the window', () => {
    it('is only its icon, and hover says which one the window has', async () => {
        draw(null);

        const trigger = focus('Environment of the window: Staging');

        expect(trigger).toHaveTextContent('');
        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent(
            'Environment of the window: Staging',
        );
    });

    it('says there is none when the window has none', () => {
        windowChooses(undefined);
        draw(null);

        expect(screen.getByRole('button', { name: 'Environment: none' })).toBeVisible();
    });

    it('follows the window when what it had pinned was deleted', () => {
        draw('gone');

        expect(
            screen.getByRole('button', { name: 'Environment of the window: Staging' }),
        ).toBeVisible();
    });

    it('pins the environment chosen from the list', async () => {
        const onChange = draw(null);

        open('Environment of the window: Staging');
        fireEvent.click(await screen.findByRole('menuitem', { name: 'Local' }));

        expect(onChange).toHaveBeenCalledWith(local.id);
    });
});

describe('the environment a connection pinned', () => {
    it('is named on the bar, with nothing to repeat on hover', () => {
        draw(local.id);

        const trigger = focus('Environment of this connection: Local');

        expect(trigger).toHaveTextContent('Local');
        expect(screen.queryByRole('tooltip')).toBeNull();
    });

    it('repeats on hover a name the bar cuts', async () => {
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(400);
        draw(local.id);

        focus('Environment of this connection: Local');

        await expect(screen.findByRole('tooltip')).resolves.toHaveTextContent('Local');
    });

    it('goes back to the window from the first line of the list', async () => {
        const onChange = draw(local.id);

        open('Environment of this connection: Local');
        fireEvent.click(
            await screen.findByRole('menuitem', { name: 'Same as the window: Staging' }),
        );

        expect(onChange).toHaveBeenCalledWith(null);
    });

    /** Creating and managing live beside the origin; the bar only chooses. */
    it('offers only the window and the environments', async () => {
        draw(local.id);
        open('Environment of this connection: Local');
        await screen.findByRole('menuitem', { name: 'Staging' });

        expect(document.querySelector('[data-part="menu-content"]')).toHaveAttribute(
            'data-fit-trigger',
        );
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Same as the window: Staging',
            'Local',
            'Staging',
        ]);
    });
});

describe('a workspace with no environments', () => {
    it('still opens, on its single line', async () => {
        envStore.setState({ activeEnvironmentIds: {}, environments: [] });
        draw(null, []);
        open('Environment: none');
        await screen.findByRole('menuitem', { name: 'Same as the window: none' });

        expect(screen.getAllByRole('menuitem')).toHaveLength(1);
        expect(screen.queryByRole('separator')).toBeNull();
    });
});
