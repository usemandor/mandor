import { grpcContractStore } from '@mandor/grpc-editor';
import { success } from '@mandor/ipc';
import { shellStore } from '@mandor/shell';
import { editorAt } from '@mandor/ui/testing/editors-in';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { syncBridge } from '../../../../src/renderer/app/sync-bridge.js';
import { RequestSections } from '../../../../src/renderer/features/requests/components/panel/RequestSections.js';
import { requestsStore } from '../../../../src/renderer/features/requests/requests-store.js';
import { AppProviders } from '../../support/app-providers.js';
import { CONTRACT, GET_ORDER, GRPC_RESOURCE, grpcRequest } from '../../support/grpc-fixtures.js';
import { GRPC_SECTIONS, lazyLoaded } from '../../support/lazy-loaded.js';

/** GrpcSections, with the message editor and rail it opens on. */
async function draw(block: Record<string, unknown> = {}, onChange = vi.fn()) {
    const request = grpcRequest(block);

    requestsStore.setState({ requests: { [GRPC_RESOURCE]: request } });
    render(
        <RequestSections
            environment={undefined}
            onChange={onChange}
            onVariablesChange={() => undefined}
            request={request}
            resource={GRPC_RESOURCE}
        />,
        { wrapper: AppProviders },
    );
    await lazyLoaded(GRPC_SECTIONS);

    return { onChange, request };
}

async function settings(): Promise<void> {
    await act(() => {
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Settings' }));

        return Promise.resolve();
    });
}

/** A field of the app is an editable line: it is written as typing writes it. */
function write(field: string, value: string): void {
    const line = screen.getByRole('textbox', { name: field });

    line.textContent = value;
    fireEvent.input(line);
}

beforeEach(() => {
    vi.restoreAllMocks();
    shellStore.getState().reset();
    grpcContractStore.setState({ facts: {}, revision: 0 });
    vi.spyOn(syncBridge.grpc, 'contract').mockResolvedValue(success(CONTRACT));
});

afterEach(() => {
    cleanup();
    requestsStore.getState().reset();
    shellStore.getState().reset();
});

describe('the sections of a gRPC request (GrpcSections)', () => {
    it('offers no jar of cookies, since a call carries none', async () => {
        await draw();

        expect(screen.queryByRole('button', { name: 'Cookies' })).toBeNull();
    });

    it('opens on the message, with the metadata one tab away and no body', async () => {
        await draw();

        expect(screen.getByRole('tab', { name: 'Message', selected: true })).toBeVisible();
        expect(screen.getByRole('tab', { name: 'Metadata' })).toBeVisible();
        expect(screen.getByRole('tab', { name: 'Auth' })).toBeVisible();
        expect(screen.queryByRole('tab', { name: 'Body' })).toBeNull();
        expect(screen.queryByRole('tab', { name: 'Headers' })).toBeNull();
    });

    /** GrpcMessageEditor */
    it('hands what is written back as the message of the call', async () => {
        const { onChange, request } = await draw({ message: '{}' });

        await act(async () => {
            (await editorAt(0)).typeOver('{"id":"7"}');
        });

        expect(onChange).toHaveBeenLastCalledWith({
            grpc: { ...request.grpc, message: '{"id":"7"}' },
        });
    });

    /** GrpcMessageRail */
    it('writes the example of the type of the method', async () => {
        const { onChange, request } = await draw({ method: GET_ORDER.path });

        await act(async () => {
            fireEvent.click(await screen.findByRole('button', { name: 'Example from the type' }));
        });

        expect(onChange).toHaveBeenLastCalledWith({
            grpc: { ...request.grpc, message: GET_ORDER.example },
        });
        expect(screen.queryByRole('button', { name: 'Ask the server' })).toBeNull();
    });

    it('offers to ask the server while nothing is known of it', async () => {
        const ask = vi.spyOn(syncBridge.grpc, 'contract');

        await draw({ definition: undefined });
        expect(ask).not.toHaveBeenCalled();
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Ask the server' }));

            return Promise.resolve();
        });

        expect(ask).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('button', { name: 'Ask the server' })).toBeNull();
    });
});

describe('the settings of a gRPC call (GrpcSettings, GrpcNumberRow)', () => {
    it('says what the call does when nothing is written', async () => {
        await draw();
        await settings();

        expect(screen.getByRole('textbox', { name: 'Deadline' })).toHaveTextContent('0');
        expect(screen.getByRole('textbox', { name: 'Connection wait' })).toHaveTextContent('10000');
        expect(screen.getByRole('textbox', { name: 'Receive limit' })).toHaveTextContent('100');
        expect(screen.getByRole('textbox', { name: 'Keepalive' })).toHaveTextContent('0');
        expect(screen.getByRole('switch', { name: 'Include default values' })).toBeChecked();
    });

    it.each([
        ['Authority', 'api.shop', { authority: 'api.shop' }],
        ['Deadline', '500', { deadlineMs: 500 }],
        ['Connection wait', '900', { connectTimeoutMs: 900 }],
        ['Keepalive', '30000', { keepaliveMs: 30000 }],
    ])('writes the %s in the block of the call', async (field, value, written) => {
        const { onChange, request } = await draw();

        await settings();
        write(field, value);

        expect(onChange).toHaveBeenLastCalledWith({ grpc: { ...request.grpc, ...written } });
    });

    it.each([
        ['Deadline', { deadlineMs: 5 }, 'deadlineMs'],
        ['Keepalive', { keepaliveMs: 5 }, 'keepaliveMs'],
    ])('drops a %s of zero, which is none', async (field, block, key) => {
        const { onChange } = await draw(block);

        await settings();
        write(field, '0');

        expect(onChange.mock.lastCall?.[0]).toMatchObject({ grpc: { [key]: undefined } });
    });

    it('writes the limit and the certificate with the settings of the request', async () => {
        const { onChange } = await draw();

        await settings();
        write('Receive limit', '7');
        expect(onChange).toHaveBeenLastCalledWith({ settings: { maxResponseSizeMiB: 7 } });

        fireEvent.click(screen.getByRole('switch', { name: 'Verify the TLS certificate' }));
        expect(onChange).toHaveBeenLastCalledWith({ settings: { validateTls: false } });
    });

    /** A gRPC call dials on its own, and holds its handshake to the same rows as a request. */
    it('asks the versions and suites of TLS as a request over HTTP does', async () => {
        const { onChange } = await draw();

        await settings();

        expect(screen.getByRole('combobox', { name: 'Oldest TLS version' })).toBeVisible();
        expect(screen.getByRole('combobox', { name: 'Newest TLS version' })).toBeVisible();
        write('Cipher suites', 'ECDHE-RSA-AES128-GCM-SHA256');
        expect(onChange).toHaveBeenLastCalledWith({
            settings: { tlsCiphers: 'ECDHE-RSA-AES128-GCM-SHA256' },
        });
    });

    it('leaves out the default values only when told to', async () => {
        const { onChange, request } = await draw();

        await settings();
        fireEvent.click(screen.getByRole('switch', { name: 'Include default values' }));

        expect(onChange).toHaveBeenLastCalledWith({
            grpc: { ...request.grpc, includeDefaults: false },
        });
    });
});
