import { createDraw, type DynamicDraw } from './dynamic-draw.js';
import { DYNAMIC_GENERATORS } from './dynamic-generators.js';
import { DYNAMIC_ALIASES, DYNAMIC_NAMES } from './dynamic-names.js';

type DynamicName = (typeof DYNAMIC_NAMES)[number];

/** Where one resolution keeps its draw and the values already read. */
const SEND = Symbol('send');

type Sending = { [SEND]: { draw: DynamicDraw; made: Map<DynamicName, string> } };

function read({ draw, made }: Sending[typeof SEND], name: DynamicName): string {
    const value = made.get(name) ?? DYNAMIC_GENERATORS[name](draw);

    made.set(name, value);

    return value;
}

function accessorOf(name: DynamicName, enumerable: boolean): PropertyDescriptor {
    return {
        enumerable,
        get(this: Sending): string {
            return read(this[SEND], name);
        },
    };
}

/**
 * One accessor per name, shared by every resolution: a new one then costs next to nothing. The
 * other names of a variable answer what it does and are not listed.
 */
const ACCESSORS: PropertyDescriptorMap = Object.fromEntries([
    ...DYNAMIC_NAMES.map((name) => [name, accessorOf(name, true)] as const),
    ...Object.entries(DYNAMIC_ALIASES).map(
        ([other, name]) => [other, accessorOf(name, false)] as const,
    ),
]);

/**
 * The built-in dynamic values of one resolution. Each is made when it is first read and kept, so
 * a send pays only for the names its text holds and reads the same value wherever one repeats.
 * The names that describe a person, a place or a company read the same one. Made per send:
 * passing it on as the dynamic level of `composeScope` is all the engine needs.
 */
export function computeDynamicValues(): Record<string, string> {
    const send = { draw: createDraw(), made: new Map<DynamicName, string>() };
    const values: Record<string, string> = {};

    Object.defineProperty(values, SEND, { value: send });

    return Object.defineProperties(values, ACCESSORS);
}
