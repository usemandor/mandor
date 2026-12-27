import { EyeClosedIcon } from '@mandor/icons';
import { useMessages } from '@mandor/i18n';
import { Badge, IconButton, Input } from '@mandor/ui';
import { type ComponentProps, useEffect, useRef, useState } from 'react';

import { maskOf } from '../../lib/secret-mask.js';

type SecretFieldProps = {
    label: string;
    value: string;
    variant?: 'flat';
    onKeyDown?: ComponentProps<typeof Input>['onKeyDown'];
    /** Absent, the value is only read: revealing it shows it and writes nothing. */
    onValueChange?: (value: string) => void;
};

/**
 * A secret value wherever the window shows one: dots and a locked line while it stays hidden,
 * its text once its own eye lifted them. Revealing is an act apart — the eye lives beside the
 * value, next to the badge, and never waits for a hover; the focus alone does not reveal. A
 * focus that leaves the field hides it again, so the text never lingers on the screen.
 */
export function SecretField({ label, value, variant, onKeyDown, onValueChange }: SecretFieldProps) {
    const messages = useMessages('environment');
    const [revealed, setRevealed] = useState(false);
    const field = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const node = field.current;

        if (node === null) {
            return;
        }

        // The focus leaving for anywhere but the field itself hides the value again: reading
        // it through its own eye keeps it, walking away does not.
        const lose = (event: FocusEvent): void => {
            if (node.contains(event.relatedTarget as Node | null)) {
                return;
            }

            setRevealed(false);
        };

        node.addEventListener('focusout', lose);

        return () => {
            node.removeEventListener('focusout', lose);
        };
    }, []);

    return (
        <div
            className="flex min-w-0 flex-1 items-center gap-gap-tight"
            data-part="secret-field"
            ref={field}
        >
            <span className="flex min-w-0 flex-1 items-center">
                <Input
                    key={revealed ? 'revealed' : 'masked'}
                    className="min-w-0 flex-1"
                    disabled={!revealed || onValueChange === undefined}
                    label={label}
                    onKeyDown={onKeyDown}
                    onValueChange={(next) => {
                        onValueChange?.(next);
                    }}
                    value={revealed ? value : maskOf(value)}
                    variant={variant}
                />
            </span>
            <Badge aria-label={messages('variableSecret')} tone="neutral">
                <EyeClosedIcon size="sm" />
                {messages('keyValueSecret')}
            </Badge>
            <IconButton
                active={revealed}
                icon={revealed ? 'eye-closed' : 'eye'}
                label={revealed ? messages('keyValueHide') : messages('keyValueReveal')}
                onClick={() => {
                    setRevealed((current) => !current);
                }}
                size="sm"
            />
        </div>
    );
}
