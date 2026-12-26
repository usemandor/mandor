import { SCRIPT_LIMITS } from '@mandor/script';

import {
    scriptAreaPrefix,
    scriptPlaceKey,
    type ScriptVariablesArea,
    type ScriptVariablesPlace,
} from './script-place-key.js';

export type ScriptVariableSet = { name: string; value: string };

/** What became of the values of one run: kept, too late, or over what the place may hold. */
type ApplyVerdict = 'applied' | 'stale' | 'full';

type VariableLimits = Record<'variables' | 'variableBytes' | 'variablesBytes', number>;

export type ScriptVariables = {
    values(place: ScriptVariablesPlace): Record<string, string>;
    /** The generation a run reads when it starts, and hands back with what it set. */
    generation(place: ScriptVariablesPlace): number;
    /** Keeps what one run set, in order, the last one winning; all of it or none. */
    apply(
        place: ScriptVariablesPlace,
        generation: number,
        sets: readonly ScriptVariableSet[],
    ): ApplyVerdict;
    /** Forgets every value of an area: what a run that started before brings is dropped. */
    clear(area: ScriptVariablesArea): void;
    /** Lets go of some names of a place. A run that is on its way may still set them again. */
    drop(place: ScriptVariablesPlace, names: readonly string[]): void;
    /** What forgetting the approvals does: every place moves on, and what comes late is dropped. */
    forget(): void;
};

/** The same values for whoever keeps them on the machine, by the key of their place. */
type KeyedValues = {
    entries(key: string): [string, string][];
    /**
     * Brings back what was kept, under what was set since: a script that ran meanwhile knows
     * better, and a place that was cleared meanwhile stays empty.
     */
    restore(key: string, entries: readonly (readonly [string, string])[]): void;
};

function fits(values: ReadonlyMap<string, string>, limits: VariableLimits): boolean {
    let total = 0;

    for (const [name, value] of values) {
        const bytes = Buffer.byteLength(value);

        if (bytes > limits.variableBytes) {
            return false;
        }

        total += Buffer.byteLength(name) + bytes;
    }

    return values.size <= limits.variables && total <= limits.variablesBytes;
}

/**
 * The values scripts set, in memory: never in a file of the origin. Clearing an area or forgetting
 * the approvals moves the generation of its places on, so a run that started before cannot write
 * after.
 */
export function createScriptVariables(
    limits: VariableLimits = SCRIPT_LIMITS,
): ScriptVariables & KeyedValues {
    const places = new Map<string, Map<string, string>>();
    /** When each area was cleared, by how the keys of its places start. */
    const clearedAt = new Map<string, number>();
    let moves = 0;

    function generationOf(key: string): number {
        const moved = [...clearedAt].filter(([prefix]) => key.startsWith(prefix));

        return Math.max(0, ...moved.map(([, at]) => at));
    }

    function clearFrom(prefix: string): void {
        moves += 1;
        clearedAt.set(prefix, moves);

        for (const key of [...places.keys()].filter((each) => each.startsWith(prefix))) {
            places.delete(key);
        }
    }

    return {
        values: (place) => Object.fromEntries(places.get(scriptPlaceKey(place)) ?? []),
        generation: (place) => generationOf(scriptPlaceKey(place)),
        apply(place, started, sets) {
            const key = scriptPlaceKey(place);

            if (started !== generationOf(key)) {
                return 'stale';
            }

            const next = new Map(places.get(key));

            for (const { name, value } of sets) {
                next.delete(name);
                next.set(name, value);
            }

            if (!fits(next, limits)) {
                return 'full';
            }

            places.set(key, next);

            return 'applied';
        },
        clear: (area) => {
            clearFrom(scriptAreaPrefix(area));
        },
        drop(place, names) {
            for (const name of names) {
                places.get(scriptPlaceKey(place))?.delete(name);
            }
        },
        forget: () => {
            clearFrom('');
        },
        entries: (key) => [...(places.get(key) ?? [])],
        restore(key, entries) {
            if (generationOf(key) === 0) {
                places.set(key, new Map([...entries, ...(places.get(key) ?? [])]));
            }
        },
    };
}

/**
 * Variables that start with the values a caller hands a run or a socket, at its place: they
 * resolve as if a script had set them. None when they are more than a place holds.
 */
export function scriptVariablesHolding(
    place: ScriptVariablesPlace,
    values: Readonly<Record<string, string>>,
): ScriptVariables | null {
    const variables = createScriptVariables();
    const sets = Object.entries(values).map(([name, value]) => ({ name, value }));
    const verdict = variables.apply(place, variables.generation(place), sets);

    if (verdict === 'full') {
        return null;
    }

    return variables;
}
