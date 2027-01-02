import { headerWent, wentWith } from '../support/change-tests.js';
import type { Change } from '../support/keyed-differences.js';
import { row, type LossRow } from '../support/loss-path.js';

/** What a request whose auth no scheme says reads back without: it asks for none. */
const UNSAID_AUTH = [
    'accessKeyId',
    'in',
    'name',
    'region',
    'secretAccessKey',
    'service',
    'sessionToken',
    'type',
    'value',
] as const;

function lostAuth({ was, now }: Change): boolean {
    return was !== 'digest' && (now === undefined || now === 'none');
}

/** The request the way a specification keeps it: by name, with the level that holds it. */
const REQUEST = 'items[].body';

/** The tables of rows an operation says as parameters: the switch of a row is the document's `required`. */
const PARAMETERS = ['query', 'headers', 'pathParams'] as const;

/** What an auth carries that a security scheme does not: the credentials are the person's. */
const CREDENTIALS = ['clientId', 'clientSecret', 'password', 'username'] as const;

/** What an OAuth carries beyond the urls and the scopes of its flow. */
const OAUTH_DETAILS = ['audience', 'clientAuth', 'redirectPort'] as const;

/** What a GraphQL request turns into when it is written as the POST it sends. */
const GRAPHQL_AS_POST = [
    'items[].kind',
    `${REQUEST}.body`,
    `${REQUEST}.graphql`,
    `${REQUEST}.method`,
] as const;

/** What a form field says beyond its name and its value. */
const FIELD_DETAILS = [
    'description',
    'enabled',
    'local.id',
    'meta',
    'required',
    'schema',
    'value',
] as const;

/** What an example says that an answer of the document has no place for. */
const EXAMPLE_DETAILS = ['cookies', 'request'] as const;

/**
 * What OpenAPI does not keep of the sample of Request, field family by field family: each is a
 * difference between the sample and what is read back, and each is a loss the format declares,
 * in an outline note before the export or in a degradation when it is read. A document has no
 * levels: its folders are tags, and what a level decides is written in each operation or not at
 * all. It takes along the environments and the docs of the workspace,
 * which a collection import does not read back.
 */
export const OPENAPI_LOSSES: readonly LossRow[] = [
    row('docs', { note: 'docInDescription' }),
    row('levels[].settings.description', { note: 'docInDescription' }),
    row('environments', { note: 'environmentAsServer' }),
    row('items[]', { note: 'routeNotWritten' }, wentWith('kind', 'request')),
    row('items[]', { note: 'noGrpc' }, wentWith('kind', 'grpc')),
    row('items[].at', { note: 'collectionNameAsFolder' }),
    row('levels[+]', { note: 'collectionNameAsFolder' }),
    row('levels[].settings.auth', { note: 'authInEachOperation' }),
    row('levels[].settings.headers', { note: 'headersInEachOperation' }),
    row('levels[].settings.scripts', { note: 'scriptsNotCarried' }),
    row('levels[].settings.variables', { note: 'noVariables' }),
    row(`${REQUEST}.url`, { note: 'baseUrlReplaced' }),
    row(`${REQUEST}.headers`, { note: 'headersInEachOperation' }),
    row(`${REQUEST}.headers[+]`, { note: 'headersInEachOperation' }),
    // A parameter has no way to say its pair is written with no `=`.
    row(`${REQUEST}.query[].bare`, { note: 'lineDetailsDropped' }),
    ...PARAMETERS.flatMap((table) => [
        row(`${REQUEST}.${table}[].enabled`, { note: 'rowsOnWhenRequired' }),
        row(`${REQUEST}.${table}[].meta`, { note: 'lineDetailsDropped' }),
        // A variable where the schema takes a number or a boolean is no example of it.
        row(`${REQUEST}.${table}[].value`, { note: 'unresolvedExamples' }),
    ]),
    // A parameter of the path is a text to a document while its row names no schema.
    row(
        `${REQUEST}.pathParams[].schema`,
        { filledIn: 'textOfThePath' },
        ({ was, now }) => was === undefined && now === '{"type":"string"}',
    ),
    row(`${REQUEST}.auth`, { note: 'authNotWritten' }),
    row(`${REQUEST}.auth`, { note: 'authInEachOperation' }),
    // The auth of the workspace a collection leaves with is at the top of the document.
    row(`${REQUEST}.auth`, { note: 'authOnceInDocument' }),
    row('levels[].settings.auth', { note: 'authOnceInDocument' }),
    ...UNSAID_AUTH.map((name) =>
        row(`${REQUEST}.auth.${name}`, { note: 'authNotWritten' }, lostAuth),
    ),
    row(
        `${REQUEST}.auth.type`,
        { degradation: 'securityHttpUnsupported' },
        ({ was }) => was === 'digest',
    ),
    row(`${REQUEST}.auth.prefix`, { note: 'authDetailsDropped' }),
    ...CREDENTIALS.map((name) => row(`${REQUEST}.auth.${name}`, { note: 'authValuesDropped' })),
    ...OAUTH_DETAILS.map((name) => row(`${REQUEST}.auth.${name}`, { note: 'authOauthDropped' })),
    ...GRAPHQL_AS_POST.map((path) => row(path, { note: 'graphqlAsPost' })),
    row(`${REQUEST}.schema`, { note: 'graphqlSchemaDropped' }),
    row(`${REQUEST}.body`, { note: 'binaryBodyDropped' }),
    ...FIELD_DETAILS.map((name) =>
        row(`${REQUEST}.body.fields[].${name}`, { note: 'formFieldDetailsDropped' }),
    ),
    // What a form says of its fields comes back as the schema of its body.
    row(
        `${REQUEST}.bodySchema`,
        { note: 'formFieldDetailsDropped' },
        ({ was }) => was === undefined,
    ),
    // A form with a variable its schema does not take shows no example, and reads back a sample.
    row(`${REQUEST}.body.fields[].value`, { note: 'unresolvedExamples' }),
    row(`${REQUEST}.settings`, { note: 'settingsDropped' }),
    row(`${REQUEST}.scripts`, { note: 'scriptsNotCarried' }),
    row(`${REQUEST}.examples<order>`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].headers[].schema`, { note: 'exampleDetailsDropped' }),
    // The media type of the answer says its type: a header that says more has no other place.
    row(
        `${REQUEST}.examples[].headers[]`,
        { note: 'exampleDetailsDropped' },
        headerWent('content-type'),
    ),
    ...EXAMPLE_DETAILS.map((name) =>
        row(`${REQUEST}.examples[].${name}`, { note: 'exampleDetailsDropped' }),
    ),
];
