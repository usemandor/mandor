import { shellStore } from '@mandor/shell';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { carriesCookies } from '../../../src/renderer/response/lib/carries-cookies.js';
import { ResponsePanel } from '../../../src/renderer/response/ResponsePanel.js';
import { AppProviders } from '../support/app-providers.js';
import { httpResponseWith, textBody } from '../support/http-response.js';

const HTTP = httpResponseWith({ body: textBody('x') });
const GRPC = { ...HTTP, status: 0, statusText: 'OK' };

afterEach(() => {
    cleanup();
    shellStore.getState().reset();
});

describe('the tab of the cookies of an answer (CookiesTab)', () => {
    it('is there for an HTTP answer and not for a gRPC one', () => {
        expect(carriesCookies({ status: 200 })).toBe(true);
        expect(carriesCookies({ status: 16 })).toBe(false);
    });

    it('opens the body where the section left open was the cookies', () => {
        render(<ResponsePanel resource="r1" response={HTTP} />, { wrapper: AppProviders });
        fireEvent.mouseDown(screen.getByRole('tab', { name: 'Cookies' }));
        fireEvent.click(screen.getByRole('tab', { name: 'Cookies' }));
        cleanup();
        render(<ResponsePanel resource="r1" response={GRPC} />, { wrapper: AppProviders });

        expect(screen.queryByRole('tab', { name: 'Cookies' })).toBeNull();
        expect(screen.getByRole('tab', { name: 'Body' })).toHaveAttribute('aria-selected', 'true');
    });
});
