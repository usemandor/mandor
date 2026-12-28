import type { Environment, MessagePayloadType } from '@mandor/schema';
import { render } from '@testing-library/react';
import { type ReactNode, useState } from 'react';

import { ConnectionComposer } from '../../../../src/renderer/features/connections/components/strip/ConnectionComposer.js';
import type { ComposerEvent } from '../../../../src/renderer/events/composer-events-store.js';

import { AppProviders } from '../../support/app-providers.js';

export type HarnessProps = {
    environment?: Environment | undefined;
    event?: ComposerEvent | undefined;
    onPayloadChange?: (payload: string) => void;
    payloadType?: MessagePayloadType;
};

function Harness({
    environment,
    event,
    onPayloadChange,
    payloadType: declared,
}: HarnessProps): ReactNode {
    const [live, setLive] = useState<ComposerEvent | undefined>(event);
    const [payloadType, setPayloadType] = useState<MessagePayloadType>(declared ?? 'json');

    return (
        <ConnectionComposer
            connectionId="alpha"
            environment={environment}
            event={live}
            onVariablesChange={() => undefined}
            onBinaryEncodingChange={() => undefined}
            onPayloadChange={
                onPayloadChange ??
                ((payload) => {
                    setLive((current) =>
                        current === undefined ? undefined : { ...current, dirty: true, payload },
                    );
                })
            }
            onPayloadTypeChange={setPayloadType}
            payloadType={payloadType}
        />
    );
}

export function mount(props: HarnessProps = {}): void {
    render(<Harness {...props} />, { wrapper: AppProviders });
}
