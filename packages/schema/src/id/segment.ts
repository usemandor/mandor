/** Portable file-name ceiling: Linux takes 255 bytes, so an id of wide letters holds fewer. */
export const MAX_SEGMENT_LENGTH = 255;

/** What an id minted here may take: it names a `.yaml`, and the two are one file name. */
export const MAX_NEW_SEGMENT_LENGTH = MAX_SEGMENT_LENGTH - '.yaml'.length;
