/** The bytes of a kibibyte and of a mebibyte, the units the size limits are kept in. */
export const KIB_BYTES = 1024;
export const MIB_BYTES = 1024 * KIB_BYTES;

/** The units a size is named in, the largest first. */
const UNITS = [
    { bytes: 1024 * MIB_BYTES, name: 'GB' },
    { bytes: MIB_BYTES, name: 'MB' },
    { bytes: KIB_BYTES, name: 'kB' },
] as const;

/** The name of a limit, the same in every language: `512 kB`, `64 MB`, `1 GB`. */
export function sizeNameOf(bytes: number): string {
    const unit = UNITS.find((each) => bytes % each.bytes === 0) ?? UNITS[2];

    return `${String(bytes / unit.bytes)} ${unit.name}`;
}
