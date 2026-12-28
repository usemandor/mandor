import { z } from 'zod';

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
    'responseHeaderDetailsDropped',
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
};

export const degradationSchema = z
    .object({
        code: z.enum(DEGRADATION_CODES),
        values: z.record(z.string(), z.string()),
    })
    .strict();

/** One thing lost. A loss with nothing to fill in takes no values. */
export function degradation(
    code: DegradationCode,
    values: Readonly<Record<string, string>> = {},
): Degradation {
    return { code, values };
}
