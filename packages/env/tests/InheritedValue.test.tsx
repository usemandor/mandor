import { MessagesProvider } from '@mandor/i18n';
import { success } from '@mandor/ipc';
import { createEnvironment } from '@mandor/schema';
import { bridge, shellStore } from '@mandor/shell';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VariablePopoverBody } from '../src/components/field/VariablePopoverBody.js';
import { envStore } from '../src/env-store.js';
import { useVariableScope } from '../src/hooks/useVariableScope.js';

const prod = createEnvironment({
    id: 'prod',
    name: 'Prod',
    variables: [
        { name: 'host', value: 'api.test', enabled: true, secret: false },
        { name: 'port', value: '80', enabled: true, secret: false },
    ],
});

/** The body as the popover gives it its scope: the one of the workspace in front. */
function Body({ name }: { name: string }) {
    return (
        <VariablePopoverBody
            environment={prod}
            name={name}
            onSeeAll={() => undefined}
            onVariablesChange={() => undefined}
            scope={useVariableScope(prod)}
        />
    );
}

function show(name: string): void {
    render(
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}>
                    <Body name={name} />
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>,
    );
}

function wayBack(): HTMLElement | null {
    return screen.queryByRole('button', { name: 'Remove the value a script set' });
}

beforeEach(() => {
    shellStore.setState({ activeWorkspaceId: 'pagos' });
    envStore
        .getState()
        .showScriptVariables('pagos', 'prod', [{ name: 'host', preview: 'script.test' }]);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the value a script set, in the popover (InheritedValue)', () => {
    it('shows what goes out and turns into the editor of the written value on the way back', async () => {
        const drop = vi.spyOn(bridge.scripts, 'dropVariable').mockResolvedValue(success({}));

        show('host');

        expect(screen.getByLabelText('Variable value')).toHaveTextContent('script.test');
        expect(screen.getByText('Defined in the script')).toBeInTheDocument();

        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Remove the value a script set' }));
            await Promise.resolve();
        });

        expect(drop).toHaveBeenCalledWith({
            workspaceId: 'pagos',
            environmentId: 'prod',
            name: 'host',
        });
        expect(screen.getByLabelText('Variable value')).toHaveTextContent('api.test');
        expect(wayBack()).toBeNull();
    });

    it('offers no way back from a value the environment itself gives', () => {
        show('port');

        expect(screen.getByLabelText('Variable value')).toHaveTextContent('80');
        expect(wayBack()).toBeNull();
    });

    it('offers none from a value another level gives, which is written where it lives', () => {
        envStore.setState({
            globals: [{ name: 'region', value: 'eu', enabled: true, secret: false }],
        });
        show('region');

        expect(screen.getByLabelText('Variable value')).toHaveTextContent('eu');
        expect(screen.getByText('Defined in the globals')).toBeInTheDocument();
        expect(wayBack()).toBeNull();
    });
});
