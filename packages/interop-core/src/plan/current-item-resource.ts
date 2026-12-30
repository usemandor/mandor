import { currentItemOf, requestLineSchema, writtenItemFields } from '@mandor/schema';
import { withRowsOfPath } from '@mandor/vars';

import type { ImportResource } from '../resource/import-resource.js';
import { fingerprintOf } from './fingerprint-of.js';

const PATH_ROWS = requestLineSchema.array().default([]);

/** The resource with other fields, hashed again as the mappers hash an item. */
function withFields(resource: ImportResource, fields: Record<string, unknown>): ImportResource {
    return {
        ...resource,
        fields,
        origin: {
            ...resource.origin,
            fingerprint: fingerprintOf({ name: resource.name, ...fields }),
        },
    };
}

/**
 * A format that keeps GraphQL as a body brings a request with one: by POST it enters as the
 * GraphQL request it is, by any other method as a request with the JSON it sends.
 */
function inCurrentKind(resource: ImportResource): ImportResource {
    const current =
        resource.itemKind === null ? undefined : currentItemOf(resource.itemKind, resource.fields);

    return current?.converted
        ? withFields({ ...resource, itemKind: current.kind }, current.fields)
        : resource;
}

/** Each `:name` of the url with no row gets its empty one, whatever format brought it. */
function withPathRows(resource: ImportResource): ImportResource {
    const { url, pathParams } = resource.fields;
    const rows = PATH_ROWS.safeParse(pathParams);

    if (typeof url !== 'string' || !rows.success) {
        return resource;
    }

    const all = withRowsOfPath(url, rows.data);

    return all.length === rows.data.length
        ? resource
        : withFields(resource, { ...resource.fields, pathParams: all });
}

/** What writing an item changes of it, such as the names of its examples, before it is hashed. */
function asWritten(resource: ImportResource): ImportResource {
    if (resource.itemKind === null) {
        return resource;
    }

    const fields = writtenItemFields(resource.fields);

    return fingerprintOf(fields) === fingerprintOf(resource.fields)
        ? resource
        : withFields(resource, fields);
}

/**
 * The item a resource writes, in the form it is read in, so the next import finds what this one
 * wrote untouched. Every other resource stays as its mapper made it.
 */
export function currentItemResource(resource: ImportResource): ImportResource {
    return asWritten(withPathRows(inCurrentKind(resource)));
}
