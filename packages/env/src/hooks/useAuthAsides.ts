import type { ApiKeyPlacement, AuthConfig } from '@mandor/schema';
import { useRememberedRef } from '@mandor/ui';

import { AUTH_KINDS, kindOf, type AuthKind } from '../lib/auth-kinds.js';

type Asides = { level: string; written: Partial<Record<AuthKind, AuthConfig | undefined>> };

type Input = {
    /** Which level is being edited: what was written under it never reaches another. */
    level: string;
    value: AuthConfig | undefined;
    onChange: (auth: AuthConfig | undefined) => void;
    placements: readonly ApiKeyPlacement[];
};

/**
 * Picking a type of auth, with what was written under each one kept while the editor of the
 * level stays open: coming back to a type finds it as it was left, and one never written starts
 * empty. It lives in the memory of the window alone, with its tab, never in a file or the session.
 */
export function useAuthAsides({ level, value, onChange, placements }: Input) {
    const asidesRef = useRememberedRef<Asides>('auth-asides', { level, written: {} });

    return function choose(next: string): void {
        const chosen = AUTH_KINDS.find((entry) => entry.kind === next);

        if (chosen === undefined) {
            return;
        }

        if (asidesRef.current.level !== level) {
            asidesRef.current = { level, written: {} };
        }

        const { written } = asidesRef.current;

        written[kindOf(value)] = value;
        onChange(written[chosen.kind] ?? chosen.start(placements));
    };
}
