import { headerCame, wentWith } from '../support/change-tests.js';
import { at, row, type Answer, type LossRow } from '../support/loss-path.js';

const REQUEST = 'collections[].…items[].body';

/** A field of a request, as the request holds it and as an example of it answers with. */
function ofRequest(suffix: string, answer: Answer): LossRow[] {
    return [
        { path: at(`${REQUEST}.${suffix}`), ...answer },
        { path: at(`${REQUEST}.examples[].request.${suffix}`), ...answer },
    ];
}

/** The rows of a table of a request that Postman has no place for the type, the schema or the demand of. */
const TABLES = ['query', 'headers', 'pathParams', 'body.fields'] as const;

/**
 * What Postman does not keep of the sample of Request, field family by field family: every one is
 * a difference between the sample and what is read back, and every one is a loss the format
 * declares, in an outline note before the export or in a degradation when it is read.
 */
export const POSTMAN_LOSSES: readonly LossRow[] = [
    // A document has no place for a model: its models leave with the schemas.
    row('models', { note: 'schemasDropped' }),
    ...TABLES.flatMap((table) => [
        ...ofRequest(`${table}[].meta`, { note: 'lineDetailsDropped' }),
        ...ofRequest(`${table}[].required`, { note: 'lineDetailsDropped' }),
        ...ofRequest(`${table}[].schema`, { note: 'schemasDropped' }),
    ]),
    row(`${REQUEST}.query[].explode`, { note: 'lineDetailsDropped' }),
    row(`${REQUEST}.bodyRequired`, { note: 'bodyOptionalDropped' }),
    row(`${REQUEST}.summary`, { note: 'summaryDropped' }),
    row(`${REQUEST}.operationId`, { note: 'operationIdDropped' }),
    ...ofRequest('body.fields[].value', { degradation: 'fileFieldToCopy' }),
    ...ofRequest('body.file', { degradation: 'fileToCopy' }),
    // Which file a person chose is said by no format: the same advice asks them to choose again.
    // The request reads back with the id each of its files is chosen under, and an example
    // with none.
    row(`${REQUEST}.body.fields[].local.id`, { degradation: 'fileFieldToCopy' }),
    row(`${REQUEST}.body.local.id`, { degradation: 'fileToCopy' }),
    row(`${REQUEST}.examples[].request.body.fields[].local`, { degradation: 'fileFieldToCopy' }),
    row(`${REQUEST}.examples[].request.body.local`, { degradation: 'fileToCopy' }),
    ...ofRequest('graphql.operationName', { note: 'operationNameDropped' }),
    row(`${REQUEST}.auth.prefix`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.auth.in`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.bodySchema`, { note: 'schemasDropped' }),
    row(`${REQUEST}.examples[].schema`, { note: 'schemasDropped' }),
    row(`${REQUEST}.examples[].description`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].headers[].description`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].headers[].schema`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].responseDescription`, { note: 'exampleDetailsDropped' }),
    // An answer that does not say a type Postman has no preview for gets the header that says it.
    row(
        `${REQUEST}.examples[].headers`,
        { note: 'exampleTypeAsHeader' },
        headerCame('content-type'),
    ),
    row(`${REQUEST}.schema`, { note: 'graphqlSchemaDropped' }),
    row(`${REQUEST}.examples[].cookies[].sameSite`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].request.settings`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.settings.maxResponseSizeMiB`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.timeoutMs`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.tlsMaxVersion`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.tlsMinVersion`, { note: 'settingsDropped' }),
    row('collections[].…items[].tags', { note: 'tagsDropped' }),
    row(`${REQUEST}.headers`, { note: 'headersCopied' }),
    row(`${REQUEST}.headers[+]`, { note: 'headersCopied' }),
    row(`${REQUEST}.examples[].request.headers[+]`, { note: 'headersCopied' }),
    row('collections[].…settings.headers', { note: 'headersCopied' }),
    row('auth', { note: 'authMovedDown' }),
    row('collections[].settings.auth', { note: 'authMovedDown' }),
    row('docs', { note: 'noWorkspaceNotes' }),
    row('graphqlSchemas', { note: 'graphqlSchemaDropped' }),
    row('collections[].…items[]', { note: 'noGrpc' }, wentWith('kind', 'grpc')),
    row('grpcDefinitions', { note: 'noGrpc' }),
    row('name', { note: 'workspaceNameDropped' }),
];
