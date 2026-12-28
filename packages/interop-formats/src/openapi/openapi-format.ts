import { sniffSoleFile, type InteropFormat, type UnkeptParts } from '@mandor/interop-core';

import { sniffOpenapi } from './document/sniff-openapi.js';
import { HTTP_METHODS } from './http-methods.js';

/** What OpenAPI does with the settings of any level: a document has no levels to keep them in. */
const LEVEL_SETTINGS: UnkeptParts = {
    variables: 'noVariables',
    auth: 'authInEachOperation',
    headers: 'headersInEachOperation',
};

/**
 * What OpenAPI does with a request. It keeps the tags, the schemas and the parts of an example it
 * can say as an answer; it writes the path and not the address before it, a GraphQL request as the
 * POST it sends, and one operation for each method and path. The rest of what it loses, by detail.
 */
const REQUEST: NonNullable<InteropFormat['unkept']['request']> = {
    settingsKept: [],
    baseUrl: 'baseUrlReplaced',
    graphqlAsHttp: 'graphqlAsPost',
    routes: {
        loss: 'routeNotWritten',
        methods: HTTP_METHODS,
        unnamed: 'operationIdRepeated',
    },
    lost: {
        authAws: 'authNotWritten',
        authDigest: 'authNotWritten',
        authOauth: 'authOauthDropped',
        authPlace: 'authNotWritten',
        authPrefix: 'authDetailsDropped',
        authValues: 'authValuesDropped',
        bodyFile: 'binaryBodyDropped',
        bodyText: 'bodyTextRewritten',
        cookieSameSite: 'exampleDetailsDropped',
        exampleAuth: 'exampleDetailsDropped',
        exampleBodyless: 'exampleDetailsDropped',
        exampleExtras: 'exampleDetailsDropped',
        exampleTypeHeader: 'exampleDetailsDropped',
        exampleSettings: 'exampleDetailsDropped',
        exampleTransmission: 'headersOfTransmission',
        formFieldUnsaid: 'formFieldDetailsDropped',
        graphqlSchema: 'graphqlSchemaDropped',
        headerNotParameter: 'headersNotParameters',
        lineMeta: 'lineDetailsDropped',
        pathParamOff: 'rowsOnWhenRequired',
        repeatedNameApart: 'repeatedNamesGrouped',
        rowsOnOff: 'rowsOnWhenRequired',
        schemaUnreadable: 'schemaUnreadable',
        unresolvedExample: 'unresolvedExamples',
    },
};

/**
 * OpenAPI as the app lists it, Swagger 2.0 and OpenAPI 3.x alike. The parser weighs megabytes of
 * dependency tree: the codec loads when an import or an export asks for it, never at startup,
 * and never inside the renderer. Exporting writes OpenAPI 3.1 in YAML, or 3.2 when a request
 * is a QUERY: the one version the workspace speaks whole, and the one that can say it.
 */
export const openapiFormat: InteropFormat = {
    id: 'openapi',
    label: 'OpenAPI',
    reads: ['yaml', 'yml', 'json'],
    marks: ['openapi:', '"openapi"', 'swagger:', '"swagger"'],
    writes: ['yaml', 'yml'],
    json: true,
    scopes: ['collection'],
    beside: ['environment', 'doc'],
    input: 'file',
    unwritten: { message: 'messagesNotHttp' },
    unkept: {
        collection: { ...LEVEL_SETTINGS, items: 'collectionNameAsFolder' },
        folder: LEVEL_SETTINGS,
        asServer: { environment: 'environmentAsServer', noAddress: 'noServerAddress' },
        docs: 'docInDescription',
        writesScripts: false,
        // A level has no place for them: each operation points at the component of the ones it takes.
        responsesOnRequests: true,
        namesModels: true,
        authOnce: 'authOnceInDocument',
        request: REQUEST,
    },
    sniff: sniffSoleFile(sniffOpenapi),
    load: async () => (await import('./openapi-codec.js')).openapiCodec,
};
