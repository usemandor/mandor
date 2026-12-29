import { useMessages } from '@mandor/i18n';
import { SendIcon, ViewListIcon } from '@mandor/icons';
import { Button, useRemembered } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { usePossibleResponses } from '../../hooks/usePossibleResponses.js';
import { PossibleResponses } from './PossibleResponses.js';

type SendIdleProps = { resource: string };

/**
 * The half before a send: it says what will appear in it and, when the request documents what it
 * may get, a button to read it here meanwhile. Nothing opens until somebody presses it.
 */
export function SendIdle({ resource }: SendIdleProps) {
    const responses = usePossibleResponses(resource);
    const [reading, setReading] = useRemembered('possible-responses', false);

    if (reading && responses.length > 0) {
        return (
            <PossibleResponses
                onClose={() => {
                    setReading(false);
                }}
                resource={resource}
                responses={responses}
            />
        );
    }

    return (
        <IdleMessage>
            <PossibleResponsesButton
                count={responses.length}
                onOpen={() => {
                    setReading(true);
                }}
            />
        </IdleMessage>
    );
}

function IdleMessage({ children }: PropsWithChildren) {
    const labels = useMessages('requests');

    return (
        <div
            className="flex h-full min-h-0 min-w-0 flex-col items-center justify-center-safe gap-gap-group overflow-y-auto p-pad-panel text-center text-sm text-text-secondary"
            data-part="response-summary"
            data-state="idle"
        >
            <SendIcon size="xl" />
            <span className="text-balance">{labels('responseIdle')}</span>
            {children}
        </div>
    );
}

type PossibleResponsesButtonProps = { count: number; onOpen: () => void };

function PossibleResponsesButton({ count, onOpen }: PossibleResponsesButtonProps) {
    const labels = useMessages('requests');

    if (count === 0) {
        return null;
    }

    return (
        <Button onClick={onOpen}>
            <ViewListIcon size="sm" />
            {labels('possibleResponses')}
        </Button>
    );
}
