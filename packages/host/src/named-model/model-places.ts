import { modelLevelFile, modelPlaces } from '@mandor/store-fs';

import { treePathspecs } from '../tree/tree-pathspecs.js';

/** The pathspecs of the tree of models. */
export const { levelPlace, linePlace, holderName } = treePathspecs({
    levelFile: modelLevelFile,
    lineFiles: modelPlaces,
});
