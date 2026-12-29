import { z } from 'zod';

import { PART_CODES, type KeptParts } from './part-names.js';

/** Everything a format can say it lost on the way in. The window has the words for each. */
export const DEGRADATION_CODES = [
    'audienceNotKept',
    'authNoEquivalentCollection',
    'authNoEquivalentFolder',
    'authNoEquivalentRequest',
    'authNoEquivalentWorkspace',
    'authRefusedCollection',
    'authRefusedFolder',
    'authRefusedRequest',
    'authRefusedWorkspace',
    'bodyDescriptionDropped',
    'bodyModeUnsupported',
    'bodyNotRendered',
    'bodySparqlAsText',
    'bodyTypeAsText',
    'bodyTypeEmpty',
    'bodyTypesDropped',
    'certificateNotImported',
    'channelParametersFilled',
    'collectionKeepsNoAuth',
    'collectionKeepsNoDescription',
    'collectionKeepsNoHeaders',
    'collectionKeepsNoResponses',
    'collectionKeepsNoVariables',
    'collectionKeyNotImported',
    'contentTypeAsText',
    'convertedOpenapi30',
    'convertedSwagger',
    'cookiesOneWay',
    'descriptionsNotKept',
    'disabledBody',
    'documentVersionDropped',
    'documentWarning',
    'dynamicVariableUnsupported',
    'linksDropped',
    'parameterDeprecationDropped',
    'securitiesDropped',
    'tokenPrefixNotKept',
    'tokenPlaceNotKept',
    'fileFieldToCopy',
    'fileToCopy',
    'folderKeepsNoAuth',
    'folderKeepsNoDescription',
    'folderKeepsNoHeaders',
    'folderKeepsNoResponses',
    'folderKeepsNoVariables',
    'folderSettingsNotImported',
    'folderVariablesWin',
    'globalsKept',
    'harBodyBinary',
    'harEntriesCombined',
    'harEntryBadMethod',
    'harEntryBadUrl',
    'harExtrasNotImported',
    'harResponseBinary',
    'harResponsesCapped',
    'keptAsYours',
    'kindLeftOut',
    'leftOutConnections',
    'leftOutMessages',
    'leftOutRequests',
    'multipartNoFields',
    'namespaceOnConnection',
    'noPlaceCollection',
    'noPlaceFolder',
    'noPlaceRequest',
    'noServer',
    'onlyFirstServer',
    'pathNotNormalized',
    'pathPartAsVariable',
    'pathPartAsVariableValued',
    'pkceAlways',
    'postmanKeyNotImported',
    'protocolAsWebsocket',
    'serverWithoutTransport',
    'proxyNotImported',
    'redirectNotUsed',
    'requestVariablesNotImported',
    'scriptsNotApproved',
    'secretCollectionVariableNotImported',
    'secretEntersEmptyEnvironment',
    'secretEntersEmptyGlobals',
    'secretFolderVariableNotImported',
    'sectionDropped',
    'securityApiKeyPlace',
    'securityApiKeyUnplaced',
    'securityFlowNoAuthorizationUrl',
    'securityFlowNoTokenUrl',
    'securityFlowsUnsupported',
    'securityHttpUnsupported',
    'securityNotDeclared',
    'securityTypeUnsupported',
    'serverVariablesFilled',
    'settingNoEquivalent',
    'templateUnsupported',
    'urlFragmentNotKept',
    'urlNotWebsocket',
    'variableIsObject',
    'variableNameUnusable',
] as const;

export type DegradationCode = (typeof DEGRADATION_CODES)[number];

/**
 * What a document could not carry whole, without words: the code says what happened and the values
 * fill it in, so it reads in the language of the person who imports.
 */
export type Degradation = {
    code: DegradationCode;
    values: Readonly<Record<string, string>>;
    /** What stays as the person has it, part by part: each reader has the words for them. */
    kept?: KeptParts[] | undefined;
};

const partNameSchema = z
    .object({ part: z.enum(PART_CODES), detail: z.string().optional() })
    .strict();

const keptPartsSchema = z
    .object({ name: z.string().optional(), parts: z.array(partNameSchema) })
    .strict();

export const degradationSchema = z
    .object({
        code: z.enum(DEGRADATION_CODES),
        values: z.record(z.string(), z.string()),
        kept: z.array(keptPartsSchema).optional(),
    })
    .strict();

/** One thing lost. A loss with nothing to fill in takes no values. */
export function degradation(
    code: DegradationCode,
    values: Readonly<Record<string, string>> = {},
): Degradation {
    return { code, values };
}

/** The note of the parts an update leaves as the person has them. */
export function keptAsYours(kept: KeptParts[]): Degradation {
    return { code: 'keptAsYours', values: {}, kept };
}
