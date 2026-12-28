import { DYNAMIC_ALIASES, DYNAMIC_NAMES } from './dynamic-names.js';

type DynamicName = (typeof DYNAMIC_NAMES)[number];

/**
 * The dynamic variables of Postman, which Bruno and Insomnia write the same, each as the
 * built-in one that computes it. One missing here has no value in Mandor, and an import says so
 * instead of guessing.
 */
export const POSTMAN_DYNAMIC_NAMES: ReadonlyMap<string, DynamicName> = new Map([
    ...Object.entries(DYNAMIC_ALIASES),
    ...DYNAMIC_NAMES.map((name) => [name, name] as const),
]);
