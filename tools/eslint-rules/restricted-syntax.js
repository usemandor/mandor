/** Forms of the language nothing of the repo is written in, each with what to write instead. */
export const RESTRICTED_SYNTAX = [
    {
        selector: 'ExportDefaultDeclaration',
        message: 'Named exports only: a default export hides the symbol name from the importer.',
    },
    {
        // A type that holds a function drawing a node hides the tree: whoever reads the
        // declaration cannot see what is drawn, only that something will be. The part is a
        // child of the component that declares it, and reads its context through a hook.
        selector:
            ':matches(TSFunctionType, TSMethodSignature) > TSTypeAnnotation > TSTypeReference[typeName.name=/^(ReactNode|ReactElement)$/]',
        message:
            'What is drawn is declared as a child, not as a function that draws: write the part in the tree and read its context with a hook.',
    },
    {
        // A function of the module is declared as one: it reads as a function, is there
        // before the line that uses it, and names itself in a stack trace. An arrow stays for
        // a value typed by what it must be (`const handler: Handler = …`) and for callbacks.
        selector:
            ':matches(Program, ExportNamedDeclaration) > VariableDeclaration[kind="const"] > VariableDeclarator:not([id.typeAnnotation]) > ArrowFunctionExpression.init',
        message:
            'A function of the module is a function declaration: write `function name(…)`, not `const name = (…) =>`.',
    },
    {
        // The bundle is written in ASCII, and a raw template cannot say a character with an
        // escape: the build refuses it, minutes after whoever wrote it moved on.
        selector:
            'TaggedTemplateExpression[tag.object.name="String"][tag.property.name="raw"] TemplateElement[value.raw=/[^\\u0000-\\u007F]/]',
        message: 'A raw template is written in ASCII: the bundle cannot escape inside it.',
    },
];
