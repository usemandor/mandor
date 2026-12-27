import type { ErrorCode, NetworkFilePurpose, NetworkState } from '@mandor/ipc';
import { DEFAULT_NETWORK_SETTINGS, type NetworkSettings } from '@mandor/schema';
import { bridge, fireAndForget, useFailureToast } from '@mandor/shell';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { sendableSettings } from './sendable-settings.js';

/** Whose secret a field keeps: the password of the written proxy, or one passphrase. */
type SecretTarget = { kind: 'proxy' } | { kind: 'certificate'; id: string };

export type NetworkEditing = {
    state: NetworkState;
    write: (settings: NetworkSettings) => void;
    /** Whether the keychain took the value; the form keeps what was typed when it did not. */
    setSecret: (target: SecretTarget, value: string) => Promise<boolean>;
    /** The path the user picked in the dialog of the system, or null. */
    chooseFile: (purpose: NetworkFilePurpose) => Promise<string | null>;
};

/**
 * The writes leave one after another: main answers each on its own, and two in flight could
 * land in the other order, leaving on disk the settings of a keystroke ago.
 */
let writing: Promise<unknown> = Promise.resolve();

/** Sends what can travel of the settings, unless main already has exactly that. */
async function send(
    typed: NetworkSettings,
    saved: RefObject<NetworkSettings>,
    onFailure: (code: ErrorCode) => void,
): Promise<void> {
    const next = sendableSettings(typed, saved.current);

    if (JSON.stringify(next) === JSON.stringify(saved.current)) {
        return;
    }

    const result = await bridge.network.write(next);

    if (!result.ok) {
        onFailure(result.error.code);

        return;
    }

    saved.current = next;
}

function keptAfter(kept: NetworkState['kept'], target: SecretTarget, value: string) {
    if (target.kind === 'proxy') {
        return { ...kept, proxyPassword: value !== '' };
    }

    const others = kept.passphrases.filter((id) => id !== target.id);

    return { ...kept, passphrases: value === '' ? others : [...others, target.id] };
}

/**
 * The network settings of this machine as the form edits them. The form keeps what is typed;
 * main gets each piece once it holds its shape, so an address half written never leaves the
 * window and never replaces the one that worked. Nothing is refused on the way: a value that is
 * not yet whole simply waits, and holds nothing else back.
 */
export function useNetworkSettings(): NetworkEditing | undefined {
    const [state, setState] = useState<NetworkState | undefined>();
    /** What main last took: it travels in place of a piece half typed. */
    const saved = useRef(DEFAULT_NETWORK_SETTINGS);
    const notifyFailure = useFailureToast();

    useEffect(() => {
        let live = true;

        // After the writes still leaving: another section may have just sent one.
        fireAndForget(
            writing
                .then(() => bridge.network.read())
                .then((result) => {
                    if (live && result.ok) {
                        saved.current = result.value.settings;
                        setState(result.value);
                    }
                }),
        );

        return () => {
            live = false;
        };
    }, []);

    const write = useCallback(
        (settings: NetworkSettings) => {
            setState((known) => (known === undefined ? known : { ...known, settings }));

            const sent = writing.then(() => send(settings, saved, notifyFailure));

            fireAndForget(sent);
            // A write that failed reaches the log and does not hold the next one back.
            writing = sent.catch(() => undefined);
        },
        [notifyFailure],
    );

    const setSecret = useCallback(async (target: SecretTarget, value: string) => {
        const result = await bridge.network.setSecret({ target, value });

        if (result.ok) {
            setState((known) =>
                known === undefined
                    ? known
                    : { ...known, kept: keptAfter(known.kept, target, value) },
            );
        }

        return result.ok;
    }, []);

    const chooseFile = useCallback(async (purpose: NetworkFilePurpose) => {
        const result = await bridge.network.chooseFile(purpose);

        return result.ok ? result.value : null;
    }, []);

    return state === undefined ? undefined : { state, write, setSecret, chooseFile };
}
