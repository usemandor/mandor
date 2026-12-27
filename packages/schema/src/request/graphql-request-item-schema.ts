import type { z } from 'zod';

import { slugSchema } from '../fields/slug-schema.js';
import { graphqlBlockSchema } from '../graphql/graphql-block.js';
import type { GraphqlRequestItem } from './graphql-request-item.js';
import { requestItemFields, withExampleSchemas } from './request-item-schema.js';

/** The fields of a GraphQL request: those of a request of HTTP, without method nor anything of a body. */
export const graphqlRequestItemFields = requestItemFields
    .omit({ method: true, body: true, bodySchema: true, bodyRequired: true })
    .extend({
        graphql: graphqlBlockSchema.default({ query: '', variables: '' }),
        schema: slugSchema.optional(),
    });

/** The GraphQL request as one flat record, envelope name included, like a request of HTTP. */
export const graphqlRequestItemSchema = graphqlRequestItemFields.transform(
    withExampleSchemas,
) satisfies z.ZodType<GraphqlRequestItem>;
