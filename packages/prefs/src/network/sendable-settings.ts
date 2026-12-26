import {
    networkSettingsSchema,
    type ClientCertificate,
    type NetworkSettings,
} from '@mandor/schema';

type Check = { safeParse: (value: unknown) => { success: boolean } };

const { proxy: PROXY, caPaths: AUTHORITIES, clientCertificates } = networkSettingsSchema.shape;

function whole<Piece>(check: Check, typed: Piece, saved: Piece): Piece {
    return check.safeParse(typed).success ? typed : saved;
}

/**
 * A certificate as it can travel. One main already has keeps its last host while the new one is
 * being typed: left out of the list, main would take its passphrase with it.
 */
function sentCertificate(
    typed: ClientCertificate,
    saved: readonly ClientCertificate[],
): ClientCertificate[] {
    const before = saved.find((certificate) => certificate.id === typed.id);
    const host = whole(clientCertificates.element.shape.host, typed.host, before?.host ?? '');

    return host === '' ? [] : [{ ...typed, host }];
}

/**
 * What goes to main of the settings as they are typed. Each piece half written waits on its own:
 * the last one main took travels in its place, and the rest of the form goes as it is.
 */
export function sendableSettings(typed: NetworkSettings, saved: NetworkSettings): NetworkSettings {
    const { mode, url, bypass, username } = typed.proxy;
    const hosts = bypass.filter((host) => PROXY.shape.bypass.element.safeParse(host).success);

    return {
        proxy: {
            mode,
            url: whole(PROXY.shape.url, url, saved.proxy.url),
            bypass: whole(PROXY.shape.bypass, hosts, saved.proxy.bypass),
            username: whole(PROXY.shape.username, username, saved.proxy.username),
        },
        caPaths: whole(AUTHORITIES, typed.caPaths, saved.caPaths),
        clientCertificates: typed.clientCertificates.flatMap((certificate) =>
            sentCertificate(certificate, saved.clientCertificates),
        ),
    };
}
