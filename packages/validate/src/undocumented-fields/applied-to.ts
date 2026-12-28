import {
    objectsOf,
    recordOf,
    type Beside,
    type SchemaObject,
} from '../instance-assist/schema-tree.js';
import { isRecord } from '../validate-value/schema-issue.js';

import type { Meets } from './variant-check.js';

/** The keywords whose schemas all describe a value, whatever it holds. */
const APPLICATORS = ['allOf', 'then', 'else'] as const;

/** The keywords whose schemas are variants: a value is described by the ones it meets. */
const CHOICES = ['anyOf', 'oneOf'] as const;

/** `dependentSchemas`, and the `dependencies` of draft 7: each applies beside the key it names. */
const DEPENDENCIES = ['dependentSchemas', 'dependencies'] as const;

function dependentOn(schema: SchemaObject, value: unknown): SchemaObject[] {
    if (!isRecord(value)) {
        return [];
    }

    return DEPENDENCIES.flatMap((keyword) =>
        Object.entries(recordOf(schema[keyword]))
            .filter(([key]) => Object.hasOwn(value, key))
            .flatMap(([, dependent]) => objectsOf(dependent)),
    );
}

/** The variants the value meets; a value that meets none is described by every one. */
function variantsOf(written: SchemaObject[], value: unknown, meets: Meets): SchemaObject[] {
    const met = written.filter((variant) => meets(variant, value));

    return met.length > 0 ? met : written;
}

/** The schemas a schema applies to one value beside itself. */
export function appliedTo(value: unknown, meets: Meets): Beside {
    return (schema) => [
        ...APPLICATORS.flatMap((keyword) => objectsOf(schema[keyword])),
        ...CHOICES.flatMap((keyword) => variantsOf(objectsOf(schema[keyword]), value, meets)),
        ...dependentOn(schema, value),
    ];
}
