/** The channels of what was sent and what came back, which only Request serves. */
export const HISTORY_CHANNELS = {
    historyList: 'history:list',
    historyRead: 'history:read',
    historyDraft: 'history:draft',
    historyDelete: 'history:delete',
    historyConfigure: 'history:configure',
    historyAppended: 'history:appended',
    historyPruned: 'history:pruned',
} as const;
