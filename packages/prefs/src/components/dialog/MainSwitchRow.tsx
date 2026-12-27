import type { Empty, Result } from '@mandor/ipc';
import { fireAndForget, useFailureToast } from '@mandor/shell';
import { SettingRow, Switch } from '@mandor/ui';
import { useEffect, useState } from 'react';

type MainSwitchRowProps = {
    help: string;
    label: string;
    /** Asks main what it holds. The row reads once: another subject is another `key`. */
    read: () => Promise<Result<{ on: boolean }>>;
    write: (on: boolean) => Promise<Result<Empty>>;
};

/**
 * A switch main holds: the row only shows it and asks main to turn it. It draws nothing until
 * main answers, turns at once, and goes back, saying why, when main refuses.
 */
export function MainSwitchRow({ help, label, read, write }: MainSwitchRowProps) {
    const notifyFailure = useFailureToast();
    const [on, setOn] = useState<boolean | undefined>();

    useEffect(() => {
        let live = true;

        fireAndForget(
            read().then((result) => {
                if (live && result.ok) {
                    setOn((known) => known ?? result.value.on);
                }
            }),
        );

        return () => {
            live = false;
        };
    }, [read]);

    if (on === undefined) {
        return null;
    }

    return (
        <SettingRow help={help} label={label}>
            <Switch
                checked={on}
                label={label}
                onCheckedChange={(next) => {
                    setOn(next);
                    fireAndForget(
                        write(next).then((result) => {
                            if (!result.ok) {
                                setOn(!next);
                                notifyFailure(result.error.code);
                            }
                        }),
                    );
                }}
            />
        </SettingRow>
    );
}
