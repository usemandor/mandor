import { cameWith, wentWith } from '../support/change-tests.js';
import { row, type LossRow } from '../support/loss-path.js';

/**
 * What AsyncAPI does not keep of the sample of Realtime, field family by field family: each is a
 * difference between the sample and what is read back, and each is a loss the format declares,
 * in an outline note before the export or in a degradation when it is read. A document has no
 * levels: its folders are tags, only the first one stays, and what a level decides is not
 * written at all. It opens on one collection and takes along the connections and the docs of the
 * workspace, which a collection import does not read back.
 */
export const ASYNCAPI_LOSSES: readonly LossRow[] = [
    row('connections', { note: 'connectionAsServer' }),
    row('docs', { note: 'docInDescription' }),
    row('levels[].settings.description', { note: 'docInDescription' }),
    row('items[]', { note: 'noGraphqlOperations' }, wentWith('kind', 'operation')),
    row('items[]', { note: 'messageNamedByAddress' }, wentWith('kind', 'message')),
    row('items[+]', { note: 'messageNamedByAddress' }, cameWith('kind', 'message')),
    row('items[]', { note: 'messageNamedByAddress' }, wentWith('kind', 'socketio')),
    row('items[+]', { note: 'messageNamedByAddress' }, cameWith('kind', 'socketio')),
    row('items[].at', { note: 'foldersFlattened' }),
    row('items[].at', { note: 'collectionNameAsFolder' }),
    row('items[].body.expectAck', { note: 'acknowledgementDropped' }),
    row('levels[]', { note: 'foldersFlattened' }),
    row('levels[+]', { note: 'collectionNameAsFolder' }),
    row('levels[].settings.scripts', { note: 'scriptsNotCarried' }),
    row('levels[].settings.variables', { note: 'noVariables' }),
];
