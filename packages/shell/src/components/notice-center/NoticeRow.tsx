import { useLanguage, useMessages } from '@mandor/i18n';
import {
    NoticeAction,
    NoticeClose,
    NoticeDetail,
    NoticeShape,
    NoticeText,
    NoticeTitle,
} from '@mandor/ui';

import type { Notice } from '../../notices.slice.js';
import { relativeTime } from './relative-time.js';
import { walkNotices } from './walk-notices.js';

/** The center keeps what went wrong: an error stays one, anything else reads as a warning. */
const ROW_TONES: Readonly<Record<Notice['tone'], 'error' | 'warning'>> = {
    error: 'error',
    info: 'warning',
    removed: 'warning',
    success: 'warning',
    warning: 'warning',
};

type NoticeRowProps = {
    notice: Notice;
    now: number;
    onDismiss: (id: string) => void;
};

/** One thing that went wrong, with when, how many times, and the way out its owner offered. */
export function NoticeRow({ notice, now, onDismiss }: NoticeRowProps) {
    const messages = useMessages('notices');
    const language = useLanguage();
    const tone = ROW_TONES[notice.tone];

    return (
        <li
            className="rounded-md border border-transparent ps-pad-panel pe-pad-control hover:veil"
            data-part="notice"
            data-tone={tone}
            onKeyDown={(event) => {
                walkNotices(event, () => {
                    onDismiss(notice.id);
                });
            }}
            tabIndex={0}
        >
            <NoticeShape tone={tone}>
                <NoticeText>
                    <NoticeTitle count={notice.count}>{notice.title}</NoticeTitle>
                    <RowDetail detail={notice.detail} />
                    <span className="text-xs text-text-secondary" data-part="notice-time">
                        {relativeTime(notice.at, now, language)}
                    </span>
                </NoticeText>
                <RowAction action={notice.action} />
                <NoticeClose
                    label={messages('dismiss')}
                    onClick={() => {
                        onDismiss(notice.id);
                    }}
                />
            </NoticeShape>
        </li>
    );
}

function RowDetail({ detail }: Pick<Notice, 'detail'>) {
    if (detail === undefined) {
        return null;
    }

    return <NoticeDetail>{detail}</NoticeDetail>;
}

function RowAction({ action }: Pick<Notice, 'action'>) {
    if (action === undefined) {
        return null;
    }

    return <NoticeAction onClick={action.onSelect}>{action.label}</NoticeAction>;
}
