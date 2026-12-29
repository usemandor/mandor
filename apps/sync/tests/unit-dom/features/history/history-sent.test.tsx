import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { HistoryGraphqlSent } from '../../../../src/renderer/features/history/components/detail/HistoryGraphqlSent.js';
import { HistoryHttpSent } from '../../../../src/renderer/features/history/components/detail/HistoryHttpSent.js';
import { HistoryNothing } from '../../../../src/renderer/features/history/components/detail/HistoryNothing.js';
import { HistorySentBody } from '../../../../src/renderer/features/history/components/detail/HistorySentBody.js';
import { HistorySentHeaders } from '../../../../src/renderer/features/history/components/detail/HistorySentHeaders.js';
import { HistorySentParams } from '../../../../src/renderer/features/history/components/detail/HistorySentParams.js';
import { HistorySentText } from '../../../../src/renderer/features/history/components/detail/HistorySentText.js';
import { HistorySideName } from '../../../../src/renderer/features/history/components/detail/HistorySideName.js';
import { AppProviders } from '../../support/app-providers.js';
import { entryOf, ID_A } from '../../support/history-fixture.js';

afterEach(() => {
    cleanup();
});

function draw(view: ReactElement): void {
    render(view, { wrapper: AppProviders });
}

function requestWith(text: string | null, url = 'http://localhost/orders') {
    const { request } = entryOf(ID_A);

    return {
        ...request,
        body: text === null ? null : ({ encoding: 'utf8', kind: 'inline', text } as const),
        url,
    };
}

function open(name: string): void {
    fireEvent.mouseDown(screen.getByRole('tab', { name }));
}

describe('what an HTTP send carried', () => {
    it('opens on the body and says so when it had none', () => {
        draw(<HistoryHttpSent request={requestWith(null)} resource="r" />);

        expect(screen.getByText('This send carried no body.')).toBeVisible();
    });

    it('lists the params of its address, each name with its value', () => {
        draw(
            <HistoryHttpSent
                request={requestWith(null, 'http://localhost/orders?limit=2&q=a%20b')}
                resource="r"
            />,
        );

        open('Params');

        expect(screen.getByRole('cell', { name: 'limit' })).toBeVisible();
        expect(screen.getByRole('cell', { name: 'a b' })).toBeVisible();
    });

    it('lists the headers that left', () => {
        draw(<HistoryHttpSent request={requestWith(null)} resource="r" />);

        open('Headers');

        expect(screen.getByRole('cell', { name: 'accept' })).toBeVisible();
    });

    it('draws the body that left with the views a response body is read by', () => {
        draw(<HistorySentBody request={requestWith('{"id":7}')} resource="r" />);

        expect(document.querySelector('[data-part="response-body"]')).not.toBeNull();
    });

    it('says when there were no params and no headers', () => {
        draw(
            <>
                <HistorySentParams url="http://localhost/orders" />
                <HistorySentHeaders headers={[]} />
            </>,
        );

        expect(screen.getByText('This send carried no params.')).toBeVisible();
        expect(screen.getByText('This send carried no headers.')).toBeVisible();
    });
});

describe('what a GraphQL send carried', () => {
    const SENT = '{"query":"{ me { id } }"}';

    it('offers its query, variables and headers', () => {
        draw(<HistoryGraphqlSent request={requestWith(SENT)} resource="r" />);

        expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
            'Query',
            'Variables',
            'Headers',
        ]);
        expect(document.querySelector('[data-part="history-sent-text"]')).not.toBeNull();

        open('Variables');

        expect(screen.getByText('This send carried no variables.')).toBeVisible();
    });

    it('shows a body it cannot read apart as it went', () => {
        draw(<HistoryGraphqlSent request={requestWith('not json')} resource="r" />);

        expect(document.querySelector('[data-part="response-body"]')).not.toBeNull();
        expect(document.querySelector('[data-part="history-sent-text"]')).toBeNull();
    });
});

describe('the small parts of a side', () => {
    it('names the side for the eye, says a phrase and reads a text', () => {
        draw(
            <>
                <HistorySideName>Request</HistorySideName>
                <HistoryNothing>Nothing here.</HistoryNothing>
                <HistorySentText label="Query" language="graphql" modelKey="t" text="{ me }" />
            </>,
        );

        expect(screen.getByText('Request')).toHaveAttribute('aria-hidden', 'true');
        expect(screen.getByText('Nothing here.')).toBeVisible();
        expect(document.querySelector('[data-part="history-sent-text"]')).not.toBeNull();
    });
});
