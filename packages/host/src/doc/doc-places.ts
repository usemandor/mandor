import { docLevelFile, docPlaces } from '@mandor/store-fs';

import { treePathspecs } from '../tree/tree-pathspecs.js';

/** The pathspecs of the tree of docs. */
export const { levelPlace, linePlace, holderName } = treePathspecs({
    levelFile: docLevelFile,
    lineFiles: docPlaces,
});
