import type { AuthTokenRequest, AuthTokenStatus, ErrorCode, Result } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';
import { useRemembered, useRememberedRef, useViewMemory } from '@mandor/ui';
import { useEffect, useEffectEvent } from 'react';

/** How long the typing has to stop before the state of the token is asked again. */
const QUIET = 250;

const NONE: AuthTokenStatus = { state: 'none', expiresAt: null };

export type TokenStatusView = {
    status: AuthTokenStatus;
    /** A token is being asked for; with a code flow, a person is at a browser. */
    busy: boolean;
    fetch: () => void;
    forget: () => void;
};

/**
 * The state of the token one level asks for, read through the bridge, with the two things a
 * person can do about it. The window never holds the token: it holds this state and nothing
 * else, and asks again whenever the level it describes changes. An answer that arrives once
 * another level is shown paints nothing: with a code flow it takes a person at a browser. The
 * tab keeps it all while another covers it, so a fetch under way ends where it was asked.
 */
export function useTokenStatus(
    request: AuthTokenRequest,
    onError: (code: ErrorCode, message: string) => void,
): TokenStatusView {
    const memory = useViewMemory();
    const [status, setStatus] = useRemembered<AuthTokenStatus>('token-status', NONE);
    const [pending, setPending] = useRemembered<readonly string[]>('token-pending', []);
    const signature = JSON.stringify(request);
    // The level an answer arrives for; none once the editor of the level is gone.
    const shownRef = useRememberedRef<string | null>('token-level', null);
    // The request for a token each level answers to: an older one, asked again, says nothing.
    const latestRef = useRememberedRef('token-asked', new Map<string, symbol>());
    // The level as it is when the typing stops, not as it was when the wait began.
    const ask = useEffectEvent(() => bridge.auth.tokenStatus(request));

    useEffect(() => {
        let live = true;
        const timer = setTimeout(() => {
            fireAndForget(
                ask().then((result) => {
                    if (live && result.ok) {
                        setStatus(result.value);
                    }
                }),
            );
        }, QUIET);

        shownRef.current = signature;

        return () => {
            // A tab that covers this one leaves the level as it is, to take what arrives.
            if (!memory.leaving) {
                shownRef.current = null;
            }

            live = false;
            clearTimeout(timer);
        };
    }, [memory, setStatus, shownRef, signature]);

    /** What an action on the level `asked` ends in: said if it failed, painted if still shown. */
    function answered<T>(asked: string, result: Result<T>, paint: (value: T) => void): void {
        if (shownRef.current === null) {
            return;
        }

        if (!result.ok) {
            onError(result.error.code, result.error.message);

            return;
        }

        if (shownRef.current === asked) {
            paint(result.value);
        }
    }

    function fetch(): void {
        const asked = signature;
        const ticket = Symbol();

        latestRef.current.set(asked, ticket);
        setPending((held) => [...held, asked]);
        fireAndForget(
            bridge.auth.tokenFetch(request).then((result) => {
                if (latestRef.current.get(asked) !== ticket) {
                    return;
                }

                setPending((held) => held.filter((one) => one !== asked));
                answered(asked, result, setStatus);
            }),
        );
    }

    function forget(): void {
        const asked = signature;

        fireAndForget(
            bridge.auth.tokenForget(request).then((result) => {
                answered(asked, result, () => {
                    setStatus(NONE);
                });
            }),
        );
    }

    return { status, busy: pending.includes(signature), fetch, forget };
}
