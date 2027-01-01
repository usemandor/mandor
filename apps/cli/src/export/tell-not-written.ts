import words from '@mandor/i18n/export-words';
import type { InteropFormat, OutlineLoss } from '@mandor/interop-core';

import type { CliIo } from '../cli/cli-io.js';
import type { ExportReport } from './export-report.js';

/** Why something does not fit, in the words the window says it with. */
const SENTENCES: Readonly<Record<string, string>> = words.loss;

/** Written another way, or elsewhere in the document: nothing the person wrote is missing. */
const KEPT = null;

/** Only ever why something is left out, which is always said, with its own head. */
const BARRED = null;

/**
 * Of what is written in part, how each loss is told: it is when something the person wrote is not
 * there. Every loss is named here, so a new one does not compile until it is decided.
 *
 * `rowsOnWhenRequired` is kept: the row is written, and every optional row switched on would say
 * it. So are the servers a document makes of connections and environments, which say it for all
 * of them whatever they hold.
 */
const SPOKEN: Readonly<Record<OutlineLoss, string | null>> = {
    acknowledgementDropped: 'Written without its acknowledgement',
    authDetailsDropped: 'Written without part of its auth',
    authInEachOperation: 'Written in each operation without its credentials',
    authOnceInDocument: 'Written once for the document without its credentials',
    authMovedDown: KEPT,
    authNotWritten: 'Written without its auth',
    authOauthDropped: 'Written without part of its auth',
    authValuesDropped: 'Written without its credentials',
    baseUrlReplaced: KEPT,
    binaryBodyDropped: 'Written without the file of its body',
    bodyOptionalDropped: 'Written without its body being optional',
    bodyTextRewritten: 'Written with its body as a value',
    collectionNameAsFolder: KEPT,
    collectionsByName: KEPT,
    connectionAsServer: KEPT,
    connectionAuthDropped: 'Written without its auth',
    connectionCredentialsDropped: 'Written without its credentials',
    connectionDialingDropped: 'Written without its connection settings',
    connectionQueryOffDropped: 'Written without the parameters switched off',
    connectionSettingsDropped: 'Written without its connection settings',
    connectionsInFirstCollection: KEPT,
    disabledScriptsDropped: 'Written without the scripts switched off',
    disabledVariablesDropped: 'Written without the variables switched off',
    docFoldersDropped: 'Written without its folder of docs',
    docInDescription: KEPT,
    environmentAsServer: KEPT,
    exampleCookiesAsHeaders: KEPT,
    exampleDetailsDropped: 'Written without part of its examples',
    exampleTypeAsHeader: KEPT,
    examplesDropped: 'Written without its examples',
    fileFieldTypeDropped: 'Written without the content type of its files',
    folderVariablesUnresolved: KEPT,
    foldersFlattened: 'Written without its folders below and their docs',
    formFieldDetailsDropped: 'Written without part of its body fields',
    globalsMovedDown: KEPT,
    graphqlAsPost: KEPT,
    graphqlSchemaDropped: 'Written without its GraphQL schema',
    protoDropped: 'Written without its .proto definition',
    headersCopied: KEPT,
    headersInEachOperation: KEPT,
    headersMovedDown: KEPT,
    headersNotParameters: 'Written without some of its headers',
    headersOfTransmission: KEPT,
    itemUnreadable: BARRED,
    lineDetailsDropped: 'Written without part of its rows',
    messageDetailsDropped: 'Written without part of its messages',
    messagesInConnectionOfName: KEPT,
    messagesNeedConnection: BARRED,
    messagesNotHttp: BARRED,
    noConnections: BARRED,
    noGraphqlOperations: BARRED,
    noEventStreams: BARRED,
    noGraphqlSockets: BARRED,
    noGrpc: BARRED,
    noGrpcConnections: BARRED,
    noMqtt: BARRED,
    noServerAddress: BARRED,
    noSocketio: BARRED,
    noStomp: BARRED,
    noVariables: 'Written without its variables',
    noWebsocketMessages: BARRED,
    noWorkspaceNotes: BARRED,
    operationIdDropped: 'Written without its operationId',
    operationIdRepeated: 'Written with an operationId from its route',
    operationNameDropped: 'Written without its operation name',
    pathParamDetailsDropped: 'Written without part of its path variables',
    repeatedNamesGrouped: 'Written with its repeated names together',
    routeNotWritten: BARRED,
    rowsOnWhenRequired: KEPT,
    schemaUnreadable: 'Written without a schema that does not read',
    schemasDropped: 'Written without its schemas',
    scriptsNotCarried: 'Written without its scripts',
    secretMarkDropped: 'Written without its secret mark and value',
    settingsDropped: 'Written without some of its settings',
    socketioOwnKind: KEPT,
    summaryDropped: 'Written without its summary',
    tagsDropped: 'Written without its tags',
    unresolvedExamples: 'Written without some of its examples',
    // A format has no file for it: said of every export, whatever the workspace holds.
    workspaceNameDropped: KEPT,
};

/** What the command line can do about a loss, said after why. */
const WAY_OUT: Partial<Record<OutlineLoss, string>> = {
    unresolvedExamples: ' `--variables resolve` writes the value, except that of a secret.',
};

const ADVICE = new Map<string, string>(Object.entries(WAY_OUT));

/** The heads by the code a report carries. */
const HEADS = new Map<string, string | null>(Object.entries(SPOKEN));

/** How many more places a line is about than the ones it names. */
export function rest(more: number | undefined): string {
    return more === undefined ? '' : ` and ${String(more)} more`;
}

type Told = { head: string; why: string; names: readonly string[]; more?: number | undefined };

function lineOf({ head, why, names, more }: Told, { label }: InteropFormat): string {
    const sentence = (SENTENCES[why] ?? why).replaceAll('{{format}}', label);

    return `${head}: ${names.join(', ')}${rest(more)}. ${sentence}.${ADVICE.get(why) ?? ''}\n`;
}

/** What did not fit in the document, on stderr: by name from the top down, and why. */
export function tellNotWritten(
    io: CliIo,
    format: InteropFormat,
    { notWritten, partly, missingModels = [], missingResponses = [] }: ExportReport,
): void {
    const told = [
        ...notWritten.map((each) => ({ ...each, head: 'Not written' })),
        ...partly.flatMap((each) => {
            const head = HEADS.get(each.why) ?? null;

            return head === null ? [] : [{ ...each, head }];
        }),
    ];

    for (const loss of told) {
        io.err.write(lineOf(loss, format));
    }

    for (const { name, calledBy, more } of missingModels) {
        io.err.write(
            `Missing model: ${name}, called by ${calledBy.join(', ')}${rest(more)}. The document points at it and no reader can follow that.\n`,
        );
    }

    for (const { name, calledBy, more } of missingResponses) {
        io.err.write(
            `Missing response: ${name}, called by ${calledBy.join(', ')}${rest(more)}. There is no example of it to write.\n`,
        );
    }
}
