/**
 * Words written with Latin letters, which `\b` can set apart. «Origins» is the domain word the
 * user sees; the banned `origin` is the remote name standing alone.
 */
const LATIN = [
    // English, which other languages borrow as they are.
    'git|commit|push|pull|merge|branch|head|origin|remote|repo|repository',
    // Spanish and Portuguese.
    'repositorio|remoto|rama|repositório|repositórios|ramificação|ramificações',
    // French and German.
    'branche|branches|référentiel|repositorium',
];

/**
 * Words of the other scripts, where `\b` cannot say where one ends. Only the ones that can mean
 * nothing else: «提交» also submits a form and «Zweig» is also a twig.
 */
const OTHER_SCRIPTS = [
    // Chinese.
    '仓库|版本库|分支',
    // Hindi, whose «ज़» may be typed as one letter or as two.
    'रिप[ॉो](?:\u095B|\u091C\u093C?)िटरी|ब्रांच|कमिट|मर्ज|रिमोट|गिट',
    // Japanese.
    'リポジトリ|ブランチ|コミット|マージ|プッシュ|リモート|プルリクエスト',
    // Russian, by the stem, from the start of a word.
    '(?<!\\p{L})(?:репозитор|коммит|ветк[аиеуо]|ветв|(?:гит|пуш)(?!\\p{L}))',
    // Korean.
    '리포지토리|레포지토리|브랜치|커밋',
];

/**
 * Git stays under the floor: nothing the person reads names it, in any language. The strings of the
 * collections and the live window of an end-to-end run answer to the same expression.
 */
export const INTERFACE_VOCABULARY = new RegExp(
    `\\b(?:${LATIN.join('|')})\\b|${OTHER_SCRIPTS.join('|')}`,
    'iu',
);
