import type { FileChoices } from '@mandor/env';
import type { ChosenFile } from '@mandor/ipc';
import type { LocalFile, RequestBody, ResourceUri } from '@mandor/schema';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { useEffect, useEffectEvent, useState } from 'react';

import { syncBridge } from '../../../app/sync-bridge.js';
import { filePlaceOf } from '../lib/file-place-of.js';
import { filesNamedBy } from '../lib/files-named.js';

type Held = { absent: ReadonlySet<string>; chosen: ReadonlyMap<string, string> };

const NOTHING: Held = { absent: new Set(), chosen: new Map() };

function heldOf(chosen: readonly ChosenFile[], absent: readonly string[]): Held {
    return { absent: new Set(absent), chosen: new Map(chosen.map(({ id, name }) => [id, name])) };
}

/** What is held once these files are chosen: each one is here, under its name. */
function withChosen(held: Held, files: readonly ChosenFile[]): Held {
    const chosen = new Map(held.chosen);
    const absent = new Set(held.absent);

    for (const { id, name } of files) {
        chosen.set(id, name);
        absent.delete(id);
    }

    return { absent, chosen };
}

function without(held: Held, id: string): Held {
    const chosen = new Map(held.chosen);
    const absent = new Set(held.absent);

    chosen.delete(id);
    absent.delete(id);

    return { absent, chosen };
}

/**
 * The files chosen on this computer for the body of one request, and which of the named ones are
 * not where they were: asked again whenever what is named changes and whenever the window is back.
 */
export function useBodyFiles(resource: ResourceUri, body: RequestBody): FileChoices {
    const notifyFailure = useFailureToast();
    const [held, setHeld] = useState(NOTHING);
    const place = filePlaceOf(resource);
    const named = filesNamedBy(body);
    const namedKey = JSON.stringify([resource, named]);
    const checkNow = useEffectEvent((): void => {
        fireAndForget(check());
    });

    async function check(): Promise<void> {
        if (place === null || named.ids.length + named.paths.length === 0) {
            setHeld(NOTHING);

            return;
        }

        const result = await syncBridge.bodyFiles.check({ ...place, ...named });

        if (result.ok) {
            setHeld(heldOf(result.value.chosen, result.value.absent));
        }
    }

    async function pick(multiple: boolean, id?: string): Promise<readonly LocalFile[]> {
        if (place === null) {
            return [];
        }

        const field = id === undefined ? {} : { id };
        const result = await syncBridge.bodyFiles.pick({ ...place, ...field, multiple });

        if (!result.ok) {
            notifyFailure(result.error.code);

            return [];
        }

        const { files } = result.value;

        setHeld((current) => withChosen(current, files));

        return files.map((file) => ({ id: file.id }));
    }

    async function forget(id: string): Promise<void> {
        if (place === null) {
            return;
        }

        setHeld((current) => without(current, id));

        const result = await syncBridge.bodyFiles.forget({ ...place, id });

        if (!result.ok) {
            notifyFailure(result.error.code);
            await check();
        }
    }

    useEffect(() => {
        checkNow();
    }, [namedKey]);

    useEffect(() => {
        function checkOnReturn(): void {
            checkNow();
        }

        window.addEventListener('focus', checkOnReturn);

        return () => {
            window.removeEventListener('focus', checkOnReturn);
        };
    }, []);

    return {
        ...held,
        forget: (id) => {
            fireAndForget(forget(id));
        },
        pick,
    };
}
