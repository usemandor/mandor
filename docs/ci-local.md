# CI local y gate en GitHub

Comandos y cuándo usarlos: `CONTRIBUTING.md` §Gates. Aquí, lo que esa tabla no dice.

## Ensayo en Docker

Requisitos: Docker Desktop con motor Linux y 8 GiB en su VM. La base de QA es `origin/main`,
traída con `git fetch`.

- Cada `ci:*` construye una imagen del árbol de trabajo (lo no commiteado entra) sobre Ubuntu
  24.04 y Node 26, con las dependencias exactas del lockfile. Instala desde los manifiestos antes
  de copiar el árbol: un cambio de código reutiliza la instalación; tocar un `package.json` o el
  lockfile la repite.
- El contenedor trabaja sobre una copia en disco Linux, sin `.git`, credenciales, `.env` ni
  `node_modules` del host, como usuario sin privilegios.
- Recursos: según lo que tenga Docker (`tools/ci/docker-resources.mjs`). Su memoria menos
  1,5 GiB, entre 4 y 12 GiB, **sin swap**; sus núcleos menos dos, entre 2 y 12 y nunca más que
  GiB; 1 GiB de memoria compartida. Con 8 núcleos y 8 GiB: 6 CPU y 6 GiB. Un run que se pasa muere por OOM y lo dice.
  Mandan `MANDOR_CI_CPUS`, `MANDOR_CI_CPUSET` y `MANDOR_CI_MEMORY`; `docker compose` a mano,
  sin ellos, da 2 CPU y 6 GiB.
- Un solo run a la vez: `docker-ci.mjs` se niega a arrancar si hay otro vivo y borra el suyo al
  terminar.
- Informe en `.local-ci/run-XXXXXXXX/`: `metadata.json` (head, base, estado del árbol),
  `output.log` y los `test-results/` de Playwright. Se conserva aunque falle. El resultado real
  es la línea `Local CI reports … (exit N)`.
- `npm run ci:e2e -- <filtro>` corre solo las specs cuya ruta contiene el filtro.
- Las apps se abren como en el Linux de GitHub (`tools/ci/run-e2e.sh`): primero los casos sin
  `@medida` de las dos, tres ventanas a la vez, y después los `@medida`, de uno en uno.
- QA revisa commits, no archivos sin commit. `QA_BASE`, `QA_BRANCH` y `QA_TITLE` reproducen los
  metadatos de un PR.
- Shell de diagnóstico: `npm run ci:build` y `docker compose -f compose.ci.yaml run --rm ci bash`.
- `ci:installers` construye AppImage y deb de las dos apps, sin publicar. No va en `ci:local`.
- `update-e2e` no tiene ensayo local: AppImage pide FUSE y NSIS pide Windows.

Docker valida Linux. Windows se comprueba en el host con `npm run verify` y `npm run test:e2e -w
apps/<app>`; macOS, en un Mac o en su runner. `tools/tests/ci/local-ci.test.mjs` comprueba que los
comandos locales son los del job Linux de `ci.yml`.

## Gate en GitHub

`ci.yml` y `qa.yml` corren en el PR y en la cola de fusión. `main` exige dos checks:
`gate`, que espera a todos los jobs de `ci.yml` (uno saltado por su condición cuenta como
superado; cualquier otro resultado lo hace fallar y lo nombra, también el de uno que GitHub nunca
llegó a correr), y `contribution rules`. Se factura por minuto y por job: Linux ×1, Windows ×2,
macOS ×10.

El PR corre Linux. La cola, que prueba la fusión exacta antes de que llegue a `main`, corre
además Windows y macOS, según el alcance. La etiqueta `ci:full` pide en el PR lo mismo que
correrá la cola; se lee al empezar la corrida, así que se pone y se relanza el workflow.

| Job                             | Qué corre                                                 | Cuándo                                                   |
| ------------------------------- | --------------------------------------------------------- | -------------------------------------------------------- |
| `checks (ubuntu-latest)`        | `npm run verify:checks`                                   | siempre                                                  |
| `build (ubuntu-latest)`         | el alcance del cambio y `npm run build`; guarda el build  | siempre                                                  |
| `tests <n>/3 (ubuntu-latest)`   | la primera mitad de `npm test`, partida con `--shard`     | siempre                                                  |
| `coverage (ubuntu-latest)`      | la segunda mitad de `npm test`: `node tools/coverage.mjs` | siempre                                                  |
| `e2e <n>/3 (ubuntu-latest)`     | todos los casos; cada máquina, un tercio de cada app      | el cambio toca algo más que prosa, tras el build         |
| `verify <n>/2 (windows-latest)` | los tests node de lo que toca el sistema, con `--shard`   | cola o `ci:full`, tras el build                          |
| `e2e system (windows-latest)`   | los casos `@sistema` de las dos apps                      | cola o `ci:full`, y el cambio toca algo más que prosa    |
| `e2e system (macos-latest)`     | lo mismo                                                  | cola o `ci:full`, y la app toca el sistema o `e2e:macos` |

- Las pruebas unitarias se parten por archivo con `vitest --shard=n/3` (tres máquinas) y la
  cobertura corre entera en su propio job: sus umbrales son del conjunto de `node-core*`, y un
  trozo no los cumple. Cada parte publica su tabla de tiempos; `unit-shards.test.mjs` exige que
  las partes sumen lo que corre `npm test`, así que un proyecto nuevo entra en las dos a la vez.
- Windows repite, en dos partes, solo los tests node de lo que puede comportarse distinto allí:
  las apps, `tools/` y los paquetes que abren archivos, arman rutas, lanzan procesos o preguntan
  por la plataforma, con los que se apoyan en ellos. La lista la saca de las fuentes
  `tools/ci/windows-tests.mjs`; lo demás lo responde Linux.
- Ningún job con ventanas, ni el `verify` de Windows, espera a `checks`, `tests` ni `coverage`:
  piden el build y nada más, así que la corrida tarda lo que su job más largo. Los minutos de un
  repo público no se cobran; un fallo de Linux ya no ahorra los de Windows y macOS.
- Los e2e de Linux abren todos los casos en tres máquinas, cada una con un tercio de los archivos
  de spec, primero tres ventanas a la vez y después, de uno en uno, los casos `@medida`, que leen
  memoria o tiempos. El reparto es por tiempo y no el `--shard` de Playwright, que corta por número
  de tests y dejaba en una sola máquina los specs de memoria, pocos tests de minutos:
  `e2e-parts.mjs` lleva, por grupo, los segundos de los archivos que pasan de diez, da a cada uno
  de los demás cinco y reparte las dos apps juntas, el más pesado primero a la parte con menos.
  El `playwright.config.ts` de cada app lee la
  parte de `MANDOR_E2E_SHARD` y el grupo de casos de `MANDOR_E2E_CASES`. `ci:local` abre las dos apps
  completas, sin partir, con los mismos dos grupos.
- Windows y macOS abren solo los casos `@sistema`, los que se apoyan en el sistema (portapapeles,
  secretos, menú, archivos vigilados, segundo arranque, diálogos, tamaño de ventana, atajos), en
  una máquina cada uno y de una ventana en una. Un guard (`tools/guards/e2e-cases.mjs`) falla si
  un caso usa algo de eso sin la etiqueta ni el motivo (`// system-policy:`), o si uno que mide
  memoria no lleva `@medida`.
- La suite entera en los tres sistemas es `e2e-full.yml`: antes de publicar (`release` no
  construye sin su verde), cada lunes, y a mano con `gh workflow run e2e-full`.
- El job `e2e` instala Electron una vez por sistema y por lockfile: `actions/cache` guarda la
  carpeta que nombra `electron_config_cache`.

- El alcance lo calcula `tools/ci/changed-scope.mjs`. Prosa (`docs/`, `skills/`, `*.md`) no abre
  ninguna ventana, ni el sitio público (`site/`, `tools/site/`, sus tests y `pages.yml`), ni la
  CLI (`apps/cli/`, `tools/cli/`).
- `cli on node 22`, que `gate` también espera: si el PR alcanza lo que la CLI lleva (`apps/cli`, los paquetes
  que bundlea, `tools/cli/`, el lockfile, `ci.yml` o el setup de vitest), instala y construye con
  Node 26 y corre sus tests y los de `runner`, más el humo del build
  (`tools/cli/smoke-cli.mjs` sobre `tools/cli/smoke-repo/`), con Node 22.19.0, el piso de su
  `engines`. Sin ensayo local.
- Un job saltado por su condición cuenta como superado: lo decidió su condición. `gate` es el único
  check del workflow, así que un job se añade, se renombra o se reparte sin tocar el ruleset
  (`.github/rulesets/main.json`, la fuente de lo que exige `main`).
- El resumen de cada corrida (la pestaña `Summary` del run) dice dónde se fue el tiempo: `checks`
  trae una tabla con lo que tardó cada gate (`tools/verify.mjs`) y `tests`, los 15 archivos
  de prueba más lentos y el total por corrida de Vitest (`tools/ci/test-timings.mjs`, sobre los
  JSON de cada parte de las pruebas). Un archivo que crece se ve en el PR que lo hizo crecer.
- `tools/verify.mjs` corre los chequeos en dos carriles a la vez: el lint en uno, los cortos en
  otro y por turno. Lo que dice cada bloque de un carril sale entero al terminar; uno que falla no
  para al resto. Los tipos, las pruebas y el build van después, solos.
- `checks` acorta además dos gates: `npm run lint` lanza un ESLint por workspace, tantos a la vez
  como núcleos haya y quepan en la memoria con lo que cada uno midió (1,5 GiB; las apps y `host`,
  más; `tools/lint.mjs` y `tools/workspace/worker-pool.mjs`, que `typecheck` usa también), e
  imprime la salida de cada uno entera y en orden; y Prettier recuerda lo que ya vio formateado
  (`--cache-strategy content`), con su caché restaurada entre corridas. ESLint no lleva caché: una regla con tipos daría un
  verde viejo.
- Pruebas: los proyectos node corren en procesos (lanzar git copia la memoria del que lo pide) y
  `dom` en hilos, con tantos trabajadores como quepan a 1,25 GiB cada uno (`vitest.config.ts`);
  cuando son menos que los núcleos, `dom` corre aparte, detrás de los demás.
- Todo job lleva `timeout-minutes`. En CI, Playwright reintenta una vez y para a los tres fallos.
- `installers` arranca solo si el PR toca un `electron-builder.yml`, `tools/ci/Dockerfile` o su
  workflow. `update-e2e` (beta → estable sobre instalación real, Linux y Windows, ~42 minutos
  facturados) solo si toca el updater, su prueba o su workflow, y a mano.
- `tools/tests/ci/ci-workflow.test.mjs` y `merge-ruleset.test.mjs` fijan todo lo anterior.
- `release` y `feed-rollback` arrancan solo a mano, desde `main`, nunca en un PR, y no tienen
  ensayo local: `tools/tests/ci/release-workflow.test.mjs` y `feed-rollback-workflow.test.mjs`
  fijan su forma.
- `pages` publica el sitio en GitHub Pages: arranca en un push a `main` que toca `site/`,
  `tools/site/` o su workflow, tras un `release` que termina bien, o a mano; nunca en un PR.
  `tools/tests/site/` prueba el build en `verify`; `tools/tests/ci/pages-workflow.test.mjs` fija su
  forma.
- `flakes` repite un test en Windows para cazar un fallo que el gate no enseña. Solo a mano o con un
  push a `flakes/**`: nunca en un PR ni por horario, y nada lo espera. Ver abajo;
  `tools/tests/ci/flakes-workflow.test.mjs` fija su forma.

## Repetir un test en Windows

`.github/workflows/flakes.yml` corre un archivo una y otra vez en `windows-latest`, sin reintento
que lo esconda, y guarda la traza de las pasadas que fallaron. Sirve para un test que falla de vez
en cuando en el runner de Windows y al reintentar pasa: desde un PR no se puede perseguir, porque
el reintento lo deja en verde. No es un check de nada y no arranca solo.

- Un e2e (`apps/<app>/tests/e2e/*.spec.ts`) corre con Playwright, tras construir esa app, con
  `--repeat-each=<n>`, `--retries=0` y `--trace=retain-on-failure`. Si falla, sube `test-results/`
  como artefacto `flakes-test-results` (siete días). Para tras cinco fallos.
- Cualquier otro archivo corre con vitest, `<n>` pasadas seguidas; el paso falla si alguna falló y
  dice cuántas.
- Lo que se pide llega al script `tools/ci/flakes-target.mjs` por `env`, nunca dentro de un
  `run`, y se valida: una ruta que parece ruta, un número de 1 a 999 y un archivo que existe en la
  rama. Lo que no casa termina el job con la razón.

Dos formas de lanzarlo:

- `gh workflow run flakes -f spec=<ruta> -f repeat=<n>` (30 por defecto), para un archivo que ya
  está en `main`: GitHub solo deja lanzar a mano un workflow que ya está en la rama predeterminada.
- Un archivo que sigue en una rama de trabajo: una rama `flakes/<nombre>` salida de ella, con un
  commit vacío cuyo título es exactamente `flakes: <ruta> x<n>`, y `git push`. El run se ve en
  `gh run list --workflow flakes`. Al terminar se borra la rama, local y en el servidor.
