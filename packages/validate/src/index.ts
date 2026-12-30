// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

export { schemaFields, type SchemaField } from './schema-fields/schema-fields.js';
export { compileSchema } from './compile-schema/compile-schema.js';
export { schemaFaults, type SchemaFault } from './compile-schema/schema-faults.js';
export type { CompiledSchema } from './compiled-schema/compiled-schema.js';
export {
    loadedSchemaChecker,
    loadSchemaChecker,
    onSchemaCheckerLoaded,
    withSchemaChecker,
} from './schema-checker/schema-checker.js';
export { validateValue } from './validate-value/validate-value.js';
export { refusesText } from './root-text/refuses-text.js';
export { undocumentedFields } from './undocumented-fields/undocumented-fields.js';
export type { SchemaIssue } from './validate-value/schema-issue.js';
export { comparisonOf, type RuleComparison } from './validate-value/rule-comparison.js';
export { laidOutJson, type JsonIndent } from './json-layout/laid-out-json.js';
export { nestsTooDeep } from './json-nesting/json-nesting.js';
export { schemaFromValue } from './schema-from-value/schema-from-value.js';
export { loadSchemaToValue, withSchemaToValue } from './schema-to-value/load-schema-to-value.js';
export { validateTemplateText, type TemplateIssue } from './validate-template/validate-template.js';
export { maskedTemplates, templateRanges } from './template-mask/template-mask.js';
export { rangeOfPointer, type TextRange } from './text-range/range-of-pointer.js';
export {
    uncheckedPatternRanges,
    uncheckedPatterns,
    type UncheckedPattern,
} from './compile-schema/unchecked-patterns.js';
export { placesIn, type PointerPlace } from './text-range/pointer-places.js';
export {
    schemaStrictnessOf,
    withAllRequired,
    withClosedObjects,
    type SchemaStrictness,
    type StrictnessState,
} from './schema-strictness/schema-strictness.js';
export { keepingStrictness } from './schema-strictness/keeping-strictness.js';
export { applyGeneratedPayload } from './schema-generation/apply-generated-payload.js';
export {
    applyGeneratedSchema,
    type ReplaceAsk,
} from './schema-generation/apply-generated-schema.js';
export { schemaOfDraft } from './schema-generation/schema-of-draft.js';
export { isBlankDraft, type DraftState } from './draft-state/draft-state.js';
export { schemaState } from './draft-state/schema-state.js';
export { payloadState } from './draft-state/payload-state.js';
export { compactJson, trailingCommas, wireJson } from './wire-json/wire-json.js';
export {
    schemaHoverAt,
    schemaSuggestionsAt,
    type SchemaHover,
} from './schema-assist/schema-assist.js';
export type {
    SchemaDoc,
    SchemaSuggestion,
    SchemaSuggestionKind,
} from './schema-assist/schema-suggestion.js';
export { keywordsOf, type SchemaDialect } from './schema-assist/schema-keywords.js';
export { ENCODINGS, FORMATS, INSTANCE_TYPES } from './schema-assist/schema-values.js';
export {
    instanceHoverAt,
    instanceSuggestionsAt,
    type InstanceHover,
} from './instance-assist/instance-assist.js';
export { resolvedSchema, type ResolvedSchema } from './named-schemas/resolved-schema.js';
export type { NamedSchemas } from './named-schemas/reached-models.js';
export { uncheckedReason, type UncheckedModel } from './named-schemas/unchecked-model.js';
export { namePlaceAt, type NamePlace } from './named-schemas/name-place.js';
export { namedRefSpans, type NameSpan } from './named-schemas/name-spans.js';
export { withReferenceAt, type WrittenReference } from './named-schemas/with-reference.js';
export { namedRefsIn } from './named-schemas/named-refs.js';
export { refCallIn, refSpanIn } from './named-schemas/ref-span.js';
export {
    ownJudge,
    unusableModels,
    type OwnFindings,
    type OwnSchema,
} from './named-schemas/own-findings.js';
export { withRefRenamed, withRefsRenamed } from './named-schemas/renamed-refs.js';
