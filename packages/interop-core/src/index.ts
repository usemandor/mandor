// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

export {
    INTEROP_PARAMETER_PLACES,
    type InteropChannel,
    type InteropDirection,
    type InteropBodyField,
    type InteropDocument,
    type InteropGroup,
    type InteropHttpOperation,
    type InteropMessage,
    type InteropMqttPublish,
    type InteropModel,
    type InteropSharedResponse,
    type InteropStompSend,
    type InteropOperation,
    type InteropExampleRequest,
    type InteropParameter,
    type InteropParameterPlace,
    type InteropPayloadSchema,
    type InteropRequestBody,
    type InteropResponseExample,
    type InteropSecurityScheme,
    type InteropServer,
    type InteropScript,
    type InteropServerVariable,
    type InteropVariable,
} from './ir/interop-document.js';
export { chooseByKey, type KeyHandlers } from './choose/choose-by-key.js';
export { authNamed, type AuthMapping } from './import/auth-of-scheme.js';
export { batchName } from './import/batch-name.js';
export { binaryBodyOf, fileRowOf, filesLeftBehind } from './import/file-body-of.js';
export { filesNamedIn, withoutFiles } from './workspace/without-files.js';
export { formBodyOf, textRowOf, type BodyMapping, type FormRow } from './import/form-body-of.js';
export { type VariablePlace, variablesOf } from './import/variables-of.js';
export { ownScriptsOf } from './import/own-scripts-of.js';
export {
    awsv4Draft,
    checkedAuth,
    loopbackPortOf,
    optionalField,
    type AuthDraft,
    type AuthResult,
    type AuthSubject,
} from './import/auth-draft.js';
export { claimRoute, slugFor, type TakenRoutes } from './import/claim-route.js';
export { claimStem } from './export/claim-stem.js';
export { wholeFile } from './export/whole-file.js';
export { clientCredentialsDraft, codeFlowDraft } from './import/oauth2-drafts.js';
export { environmentResources } from './import/environment-resources.js';
export { socketResources } from './import/socket-resources.js';
export { treeResourcesOf, type TreeMakers, type TreeWalk } from './import/tree-resources.js';
export { summaryOfName } from './workspace/summary-of-name.js';
export { operationIdOfRoute } from './workspace/operation-id-of-route.js';
export { collectionsToWrite } from './workspace/collections-to-write.js';
export { writtenAddressOf, writtenPairOf } from './export/written-address.js';
export { concreteAuthOf } from './export/concrete-auth-of.js';
export { listedRows } from './export/listed-rows.js';
export { describedRowsOf, namedRowsOf } from './export/named-rows-of.js';
export { variablesOverGlobals } from './export/variables-over-globals.js';
export { SUBPROTOCOL_HEADER, websocketHeaderRows } from './export/websocket-header-rows.js';
export { loopbackRedirectOf } from './export/loopback-redirect-of.js';
export { standardExtras } from './export/standard-extras.js';
export { withoutEmpty } from './export/without-empty.js';
export { pathParamsOf, readablePathParams } from './import/path-params-of.js';
export { readableBracedPath, readableColonPath } from './import/readable-path-names.js';
export { colonPathOfBraces, pathPlaceholdersOf } from '@mandor/vars';
export { firstNameThat, namedApart } from './import/named-apart.js';
export { TAG_SEPARATOR, tagPathOf } from './workspace/tag-paths.js';
export { templatedUrlOf } from './workspace/templated-url.js';
export { eventStreamConnectionOf } from './import/event-stream-connection.js';
export { websocketConnectionOf } from './import/websocket-connection.js';
export {
    definedOnly,
    distinct,
    type LevelSettings,
    listOrNone,
    nameOr,
    textOf,
} from './import/resource-parts.js';
export {
    filledInNotes,
    readServerVariables,
    writtenServerVariables,
} from './ir/server-variables.js';
export { urlProtocolOf } from './ir/url-protocol.js';
export { listDocuments } from './document/list-documents.js';
export type { ListedDocument, ListedFile } from './document/list-documents.js';
export { soleTextFault, textFault } from './document/text-fault.js';
export type { TextFault } from './document/text-fault.js';
export { documentRootOf } from './format/document-root.js';
export { mediaTypeOf, PLAIN_BODY_TYPES, plainWordOf } from './format/media-type-of.js';
export { isTransmissionHeader } from './format/transmission-headers.js';
export { cookieOfSetCookie, saysCookie, setCookieOf } from './format/set-cookie.js';
export { mandorDynamic, withDynamicFields, withTheirDynamics } from './format/dynamic-fields.js';
export { documentJsonOf } from './format/document-json.js';
export { documentYamlOf } from './format/document-yaml.js';
export { textOfPath } from './format/text-of-path.js';
export { exactJsonOf } from './format/exact-json.js';
export { exactJsonText } from './format/exact-json-text.js';
export { ExactNumber, longNumberOf } from './format/exact-number.js';
export { maskNumbers, type NumberMask } from './format/exact-numbers.js';
export { exactParse } from './format/exact-parse.js';
export { parsedSchema } from './format/parsed-schema.js';
export { writableArgument, writableExample } from './workspace/writable-example.js';
export { claimPayloadSchema } from './ir/claim-payload-schema.js';
export { irDiff } from './ir/ir-diff.js';
export { isRecord } from './ir/is-record.js';
export { asRecord, firstText, listAt, recordAt, textAt } from './json-schema/node-access.js';
export { commonSecurity } from './ir/common-security.js';
export { sameSet } from './ir/ir-diff-keyed.js';
export {
    mapSubschemas,
    pointerOf,
    referencesOf,
    stepText,
    withReferences,
    type Schema,
} from './json-schema/schema-walk.js';
export { loopsIn, targetOf } from './json-schema/reference-loops.js';
export { unrolledSizes } from './json-schema/unrolled.js';
export { type Described } from './json-schema/painted-schema.js';
export { shortSchema } from './json-schema/short-schema.js';
export { componentModels, type ComponentModels } from './json-schema/component-models.js';
export { followedSchemaText, selfContained } from './json-schema/self-contained.js';
export {
    asWritten,
    canonical,
    COMPONENTS,
    freeName,
    schemaComponents,
    type Hoisted,
} from './json-schema/schema-components.js';
export { FormatInputError } from './format/format-input-error.js';
export { ImportOtherAppError } from './format/import-other-app-error.js';
export type {
    FormatDocument,
    FormatFile,
    InteropCodec,
    InteropFile,
    InteropFormat,
    InteropRead,
} from './format/interop-format.js';
export { INTEROP_SCOPES, type InteropScope } from './scope/interop-scope.js';
export { halfOf, type ImportHalf } from './scope/import-half.js';
export { placesInScope, resourcesInScope } from './scope/resources-in-scope.js';
export { INTEROP_INPUTS, type InteropInput } from './format/interop-input.js';
export { readSoleDocument } from './format/read-sole-document.js';
export { soleFileOf, sniffSoleFile } from './format/sole-file.js';
export { withoutByteOrderMark } from './format/without-byte-order-mark.js';
export { childrenInOrder, inSequence } from './workspace/children-in-order.js';
export { CONNECTION_BESIDE, type ConnectionBeside } from './workspace/connection-beside.js';
export {
    CLAIMED_BODY_KEYS,
    givenNameOf,
    NAME_BESIDE,
    nameSaid,
} from './workspace/operation-of-item.js';
export { workspaceToIr } from './workspace/workspace-to-interop.js';
export { namesOfTextUntilResolved } from './workspace/text-until-resolved.js';
export { workspaceWithValues, type WriterAt } from './workspace/workspace-with-values.js';
export { selectWorkspaceData } from './workspace/select-workspace-data.js';
export { type BesideKind, workspaceDataInScope } from './workspace/workspace-data-in-scope.js';
export { besideKindOf, type OutlineKind, type OutlineLoss } from './workspace/outline-kind.js';
export { contractEditOf } from './workspace/contract-edit.js';
export { type ContractRow, saidMetaOf } from './workspace/said-meta.js';
export { type UnkeptParts } from './workspace/unkept-parts.js';
export { type OutlineNode } from './workspace/outline-node.js';
export { outlineNodeSchema, workspaceOutline } from './workspace/workspace-outline.js';
export {
    type WorkspaceCollectionSource,
    type WorkspaceData,
    type WorkspaceDoc,
    type WorkspaceFolderNode,
    type WorkspaceFolderSettings,
    type WorkspaceModel,
    type WorkspaceResponse,
} from './workspace/workspace-data.js';
export { mapSchemaTexts, schemaTextsIn } from './workspace/schema-texts.js';
export { modelsCalledBy, withReachedModels } from './workspace/workspace-models.js';
export { withReachedResponses } from './workspace/workspace-responses.js';
export {
    missingModelsOf,
    missingResponsesOf,
    type AbsentModel,
    type ModelCaller,
} from './workspace/missing-models.js';
export { interopDocumentSchema } from './ir/interop-document-schema.js';
export { interopHttpOperationSchema } from './ir/interop-http-schema.js';

export type { AppliedResource } from './resource/applied-resource.js';
export type { ExistingResource } from './resource/existing-resource.js';
export type { ImportResource } from './resource/import-resource.js';
export { importResourceSchema } from './resource/import-resource-schema.js';
export { type ResourcePlace } from './resource/resource-place.js';
export { type StorableKind } from './resource/storable-kind.js';
export { collectionResourceOf, underCollection } from './resource/collection-resource.js';
export { modelFingerprint, modelResourceOf, modelSaidOf } from './resource/model-resource.js';
export {
    responseFingerprint,
    responseResourceOf,
    responseSaidOf,
} from './resource/response-resource.js';
export {
    DEGRADATION_CODES,
    degradation,
    degradationSchema,
    keptAsYours,
    type Degradation,
    type DegradationCode,
} from './resource/degradation.js';
export { withDocumentNotes } from './resource/with-document-notes.js';

export { fingerprintOf } from './plan/fingerprint-of.js';
export { collectionFingerprint, folderFingerprint } from './resource/collection-fingerprint.js';
export { followedClaim } from './resource/claim-parts.js';
export { claimOfHeld } from './plan/follow-by-parts.js';
export { connectionClaimFingerprint } from './resource/connection-claim-fingerprint.js';
export { connectionWrittenOf } from './resource/connection-written.js';
export { PART_CODES, type KeptParts, type PartCode, type PartName } from './resource/part-names.js';
export { environmentFingerprint } from './resource/environment-fingerprint.js';
export { workspaceFingerprint } from './resource/workspace-fingerprint.js';
export {
    importPlan,
    planRewritten,
    type ImportPlan,
    type ImportPlanEntry,
    type ImportPlanEntryClass,
} from './plan/import-plan.js';
export { broughtScriptsOf, scriptsBrought } from './plan/scripts-brought.js';
export {
    collectionHomes,
    type ArrivingCollection,
    type StandingCollection,
} from './plan/collection-homes.js';
export { asCopy, IMPORT_WAYS, replacing, type ImportWay } from './plan/import-way.js';
export { withFreeRoutes } from './plan/with-free-routes.js';
export { modelsToldApart } from './plan/models-told-apart.js';
export { responsesToldApart } from './plan/responses-told-apart.js';
export { withNamesApart } from './plan/with-names-apart.js';
export { sourceKey } from './plan/source-key.js';
export { spotOf } from './plan/spot-of.js';
export {
    leaveOutUnstored,
    withSettingsKept,
    type FolderSetting,
} from './plan/leave-out-unstored.js';

// Only core takes variables from vars: a format reads the table through here.
