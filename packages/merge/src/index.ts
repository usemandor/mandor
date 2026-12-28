// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

export type { Decision } from './value/merge-conflict.js';
export { resolveFile } from './choice/resolve-file.js';
export { type FileInput, mergeFile } from './file/merge-file.js';
export { parseYaml } from './yaml/parse-yaml.js';
export type { FilePart, PartLine } from './parts/file-part.js';
export { readParts } from './parts/read-parts.js';
export { textLines } from './parts/render-value.js';
export { diffParts, type DiffPart, type DiffRow } from './parts/diff-parts.js';
export type { Mark } from './parts/mark-of.js';
export { clashText } from './clash/clash-text.js';
export {
    type ClashLine,
    type ClashPart,
    type ClashReading,
    type ClashRow,
} from './clash/clash-reading.js';
export { openClash, type OpenedClash, readClash } from './clash/read-clash.js';
export { questionsOf } from './clash/questions-of.js';
export { type Picks } from './clash/text-with.js';
export { type Pick } from './text/compose-text.js';
