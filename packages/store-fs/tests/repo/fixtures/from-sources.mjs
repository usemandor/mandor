// Lets a fixture run in its own process import the sources as they are.
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

// Node strips the types of the sources by itself, but not the `.js` they spell their imports with.
registerHooks({
    resolve(specifier, context, next) {
        if (specifier.startsWith('.') && specifier.endsWith('.js')) {
            const source = new URL(`${specifier.slice(0, -3)}.ts`, context.parentURL);

            if (existsSync(fileURLToPath(source))) {
                return { url: source.href, shortCircuit: true };
            }
        }

        return next(specifier, context);
    },
});
