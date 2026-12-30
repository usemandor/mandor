import {
    asRecord,
    componentModels,
    listAt,
    recordAt,
    textAt,
    type InteropDocument,
    type InteropGroup,
    nameOr,
} from '@mandor/interop-core';

import { documentSourceId } from '../document/document-source-id.js';
import { parseOpenapiDocument } from '../document/parse-openapi-document.js';
import { channelsOf } from './map-channels.js';
import { operationsOf } from './map-operations.js';
import { securityNamesOf, securitySchemesOf } from './map-security.js';
import { serversOf } from './map-servers.js';
import { rootExtrasOf } from './root-extras.js';
import { sharedResponsesOf } from './shared-responses.js';
import { unheldPartsOf } from './unheld-parts.js';

/**
 * An OpenAPI or Swagger document in, the shared intermediate model out. Everything the pipeline
 * does next reads this and never learns which format it came from. The identity is the title of
 * the API, not the text: the text changes with every release, the API does not.
 */
export async function documentToInterop(text: string): Promise<InteropDocument> {
    const { document, declared, notes } = await parseOpenapiDocument(text);
    const root = rootExtrasOf(document);
    const info = recordAt(document, 'info');
    const name = nameOr(String(info['title']).trim(), 'OpenAPI');
    const description = textAt(info, 'description');
    const groups = groupsOf(document);
    const found = componentModels(declared);
    const { operations, responses } = sharedResponsesOf(operationsOf(document, declared), {
        document,
        declared,
        calling: found.calling,
    });
    const models = found.models();

    return {
        name,
        ...(description === undefined ? {} : { description }),
        sourceId: documentSourceId(name),
        servers: serversOf(document),
        security: securitySchemesOf(recordAt(document, 'components')),
        channels: channelsOf(document),
        operations,
        defaultSecurity: securityNamesOf(document['security']),
        payloadSchemas: {},
        notes: [...notes, ...root.notes, ...unheldPartsOf(document, operations)],
        extras: root.extras,
        ...(groups.length === 0 ? {} : { groups }),
        ...(models.length === 0 ? {} : { models }),
        ...(responses.length === 0 ? {} : { responses }),
    };
}

/** The tags at the root as the groups they declare: their order, and the doc of each. */
function groupsOf(document: Record<string, unknown>): InteropGroup[] {
    return listAt(document, 'tags')
        .map(asRecord)
        .map((tag) => ({
            path: [String(tag['name'])],
            description: textAt(tag, 'description'),
            security: null,
            scripts: [],
            extras: {},
        }));
}
