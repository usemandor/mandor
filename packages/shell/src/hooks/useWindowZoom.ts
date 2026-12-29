import { useEffect, useState } from 'react';

import { bridge } from '../bridge.js';
import { fireAndForget } from '../fire-and-forget.js';

/** How large the whole window is drawn, in percent of the size of the app, as main holds it. */
export function useWindowZoom(): number {
    const [percent, setPercent] = useState(100);

    useEffect(() => {
        let gone = false;
        const stop = bridge.window.onZoomed((push) => {
            setPercent(push.percent);
        });

        async function read(): Promise<void> {
            const answer = await bridge.window.zoom({});

            if (!gone && answer.ok) {
                setPercent(answer.value.percent);
            }
        }

        fireAndForget(read());

        return () => {
            gone = true;
            stop();
        };
    }, []);

    return percent;
}
