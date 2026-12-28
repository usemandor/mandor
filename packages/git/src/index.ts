// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

export { GitError } from './git/git-error.js';
export { type NetworkAccess } from './git/network-access.js';
export { remoteReachable } from './git/remote-reachable.js';

export { abortMerge } from './repo/abort-merge.js';
export { aheadBehind } from './repo/ahead-behind.js';
export { blobText } from './repo/blob-text.js';
export { touchedSince } from './repo/touched-since.js';
export { cloneOrigin, type OriginCopy } from './repo/clone-origin.js';
export { cloneRepo } from './repo/clone-repo.js';
export { OriginForeignError } from './repo/origin-foreign-error.js';
export { commitAll } from './repo/commit-all.js';
export { commitMessage, type RepoChange } from './repo/commit-message.js';
export { commitPaths } from './repo/commit-paths.js';
export { concludeMerge } from './repo/conclude-merge.js';
export { deletedBySide } from './repo/deleted-by-side.js';
export { fastForward } from './repo/fast-forward.js';
export { fetchRemote } from './repo/fetch-remote.js';
export { hasCommits } from './repo/has-commits.js';
export { headCommit } from './repo/head-commit.js';
export { indexAsDisk } from './repo/index-as-disk.js';
export { initRepo } from './repo/init-repo.js';
export { isPrivateEntry } from './repo/private-dir.js';
export { setHeldAside } from './repo/held-aside.js';
export { restoreAside, setPrivateAside, untrackPrivate } from './repo/keep-private.js';
export { lastChange } from './repo/last-change.js';
export { mergeRemote } from './repo/merge-remote.js';
export { mergeTrees, type MergeTrees, type TreeBlobs } from './repo/merge-trees.js';
export { sideChange, type MergeSide, type SideChange } from './repo/side-change.js';
export { nameFirstBranch } from './repo/name-first-branch.js';
export { pushBranch } from './repo/push-branch.js';
export { recoverRepo } from './repo/recover-repo.js';
export { refusedPaths } from './repo/refused-paths.js';
export { restoreFile } from './repo/restore-file.js';
export { stageFiles } from './repo/stage-files.js';
export { status } from './repo/status.js';
export { trackedUnder } from './repo/tracked-under.js';
export { unstagedParts } from './repo/unstaged-parts.js';

export { type ChangedFile, type HistoryEntry } from './history/history-entry.js';
export { type HistoryCursor } from './history/read-history.js';
export { listChanges, type ChangeList, type ChangeSummary } from './history/list-changes.js';
export { type ChangeShow } from './history/change-filter.js';
export { readChange, type ChangeDetail, type ChangeFile } from './history/read-change.js';
export { type ChangeTexts } from './history/change-texts.js';
export { fileTexts } from './history/file-texts.js';
export { unitFiles } from './history/unit-files.js';
export { childNames } from './history/child-names.js';
export { type ChangeTitle, type TitleVerb } from './history/change-title.js';
export { type SubjectKind } from './history/subject-kind.js';
export { type Mark } from './history/change-units.js';
export { type UndoKind } from './history/undo-trailer.js';
export { unsyncedChanges } from './history/unsynced-changes.js';

export { undoChange } from './undo/undo-change.js';
export { undoScope, type UndoScope } from './undo/undo-scope.js';
export { deletionsOf, type DeletedThing } from './undo/deletions-of.js';
export { type UndoBlock, type UndoBlockReason, type UndoResult } from './undo/undo-result.js';
