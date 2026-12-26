import type { ErrorCode } from '@mandor/ipc';
import type { AuthConfig } from '@mandor/schema';
import { bridge, createPendingWrites, fireAndForget, useRepoChanged } from '@mandor/shell';
import { useEffect, useRef, useState } from 'react';

export type WorkspaceAuth = {
    /** The auth the workspace file carries, null while it names none or has not been read. */
    auth: AuthConfig | null;
    /**
     * Puts the next value on disk once the typing stops. A refusal puts the previous one back
     * and hands the code over to be told as a toast.
     */
    setAuth: (auth: AuthConfig | null, onError: (code: ErrorCode) => void) => void;
};

type AuthWrite = {
    auth: AuthConfig | null;
    onWritten: () => void;
    onRefused: (code: ErrorCode) => void;
};

// In the module and not in the hook: closing the dialog right after the last keystroke must not
// be what loses the write.
const PENDING = createPendingWrites<string, AuthWrite>(async (workspaceId, write) => {
    const result = await bridge.auth.write({ workspaceId, auth: write.auth });

    if (result.ok) {
        write.onWritten();

        return;
    }

    write.onRefused(result.error.code);
});

/** An auth as it stands on screen, with the workspace it belongs to. */
type HeldAuth = { auth: AuthConfig | null; workspaceId: string };

/**
 * Reads and writes the auth of one workspace through the bridge. What is held for another
 * workspace is never shown, so neither a switch nor a refusal that lands after it mixes them.
 * It is read again when the file of the workspace changes on disk without the window.
 */
export function useWorkspaceAuth(workspaceId: string | null): WorkspaceAuth {
    const [held, setHeld] = useState<HeldAuth | null>(null);
    /** What each workspace is known to hold on disk: where a refusal goes back to. */
    const onDisk = useRef(new Map<string, AuthConfig | null>());
    /** The edits made here, to tell whether one was made while a read travelled. */
    const edits = useRef(0);
    /** One more for each change of the file made outside: what asks for it to be read again. */
    const [changedOutside, setChangedOutside] = useState(0);
    const auth = held?.workspaceId === workspaceId ? held.auth : null;

    useEffect(() => {
        let live = true;
        const asked = edits.current;

        if (workspaceId === null) {
            return undefined;
        }

        // What still waits for this workspace lands first, or the read gives back the old file.
        fireAndForget(
            PENDING.flush(workspaceId)
                .then(() => bridge.auth.read({ workspaceId }))
                .then((result) => {
                    if (!live) {
                        return;
                    }

                    const fromDisk = result.ok ? result.value.auth : null;

                    onDisk.current.set(workspaceId, fromDisk);

                    // What was typed meanwhile is newer than what was read.
                    if (edits.current === asked) {
                        setHeld({ auth: fromDisk, workspaceId });
                    }
                }),
        );

        return () => {
            live = false;
        };
    }, [workspaceId, changedOutside]);

    useRepoChanged(
        (entity) => entity.area === 'workspace' && entity.workspaceId === workspaceId,
        () => {
            setChangedOutside((times) => times + 1);
        },
    );

    function setAuth(next: AuthConfig | null, onError: (code: ErrorCode) => void): void {
        if (workspaceId === null) {
            return;
        }

        edits.current += 1;
        setHeld({ auth: next, workspaceId });
        // A refusal puts the workspace back as it is on disk and hands the code over for a toast.
        PENDING.schedule(workspaceId, {
            auth: next,
            onWritten: () => {
                onDisk.current.set(workspaceId, next);
            },
            onRefused: (code) => {
                const auth = onDisk.current.get(workspaceId) ?? null;

                setHeld((now) => (now?.workspaceId === workspaceId ? { auth, workspaceId } : now));
                onError(code);
            },
        });
    }

    return { auth, setAuth };
}
