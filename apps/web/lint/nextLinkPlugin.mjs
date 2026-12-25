import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const webRoot = fileURLToPath(new URL("..", import.meta.url));
const parentModules = new Map([
  ["@qrk.sh/bricks/components/button", "Button"],
  [resolve(webRoot, "components/UnderlinedLink"), "UnderlinedLink"],
]);

function isNextLinkSource(node) {
  return (
    (node?.type === "Literal" && node.value === "next/link") ||
    (node?.type === "TemplateLiteral" &&
      node.expressions.length === 0 &&
      node.quasis[0].value.cooked === "next/link")
  );
}

export default definePlugin({
  meta: { name: "qrk" },
  rules: {
    "next-link-composition": defineRule({
      meta: {
        type: "problem",
        schema: [],
        messages: {
          composition:
            'Use Link as the only child of UnderlinedLink with asChild, or set role="link" on Link and pass it to the Bricks Button render prop with nativeButton={false}.',
        },
      },
      create(context) {
        const { sourceCode, filename } = context;
        const linkBindings = [];
        const parentBindings = new Map();

        return {
          ImportDeclaration(node) {
            if (isNextLinkSource(node.source)) {
              const [specifier] = node.specifiers;
              if (
                node.importKind === "type" ||
                node.specifiers.length !== 1 ||
                (specifier.type !== "ImportDefaultSpecifier" &&
                  (specifier.type !== "ImportSpecifier" ||
                    specifier.imported.name !== "default" ||
                    specifier.importKind === "type"))
              ) {
                context.report({ node, messageId: "composition" });
                return;
              }
              linkBindings.push(sourceCode.getDeclaredVariables(specifier)[0]);
              return;
            }

            const source = node.source.value;
            const modulePath = source.startsWith("@/")
              ? resolve(webRoot, source.slice(2))
              : source.startsWith(".")
                ? resolve(dirname(filename), source)
                : source;
            const exportName = parentModules.get(modulePath.replace(/\.(?:[cm]?[jt]sx?)$/, ""));
            if (exportName === undefined || node.importKind === "type") return;

            for (const specifier of node.specifiers) {
              if (
                specifier.type === "ImportSpecifier" &&
                specifier.imported.name === exportName &&
                specifier.importKind !== "type"
              )
                parentBindings.set(sourceCode.getDeclaredVariables(specifier)[0], exportName);
            }
          },
          "Program:exit"() {
            for (const binding of linkBindings) {
              for (const reference of binding.references) {
                const name = reference.identifier;
                const opening = name.parent;
                if (opening.type === "JSXClosingElement") continue;

                if (opening.type !== "JSXOpeningElement" || opening.name !== name) {
                  context.report({ node: name, messageId: "composition" });
                  continue;
                }

                const element = opening.parent;
                const parent = element.parent;
                const render =
                  parent.type === "JSXExpressionContainer" && parent.parent.type === "JSXAttribute"
                    ? parent.parent
                    : undefined;
                const wrapper = render?.parent ?? parent.openingElement;
                const parentName = wrapper?.name;
                let parentBinding;
                if (parentName?.type === "JSXIdentifier") {
                  let scope = sourceCode.getScope(parentName);
                  while (scope && !parentBinding) {
                    parentBinding = scope.set.get(parentName.name);
                    scope = scope.upper;
                  }
                }

                const component = parentBindings.get(parentBinding);
                // Props before a spread can be overridden, including the render element itself.
                const props = new Map();
                for (const attribute of wrapper?.attributes ?? []) {
                  if (attribute.type === "JSXSpreadAttribute") props.clear();
                  else props.set(attribute.name.name, attribute);
                }
                if (render && component === "Button") {
                  const nativeButton = props.get("nativeButton")?.value;
                  const role = opening.attributes.findLast(
                    (attribute) =>
                      attribute.type === "JSXSpreadAttribute" || attribute.name.name === "role",
                  )?.value;
                  if (
                    props.get("render") !== render ||
                    nativeButton?.type !== "JSXExpressionContainer" ||
                    nativeButton.expression.type !== "Literal" ||
                    nativeButton.expression.value !== false ||
                    (role?.type === "JSXExpressionContainer" ? role.expression : role)?.value !==
                      "link"
                  )
                    context.report({ node: name, messageId: "composition" });
                  continue;
                }

                const value = props.get("asChild")?.value;
                const asChild =
                  value === null ||
                  (value?.type === "JSXExpressionContainer" &&
                    value.expression.type === "Literal" &&
                    value.expression.value === true);
                const children = parent.children?.filter(
                  (child) =>
                    !(child.type === "JSXText" && child.value.trim() === "") &&
                    !(
                      child.type === "JSXExpressionContainer" &&
                      child.expression.type === "JSXEmptyExpression"
                    ),
                );
                if (
                  parent.type !== "JSXElement" ||
                  component !== "UnderlinedLink" ||
                  !asChild ||
                  children.length !== 1 ||
                  children[0] !== element
                )
                  context.report({ node: name, messageId: "composition" });
              }
            }
          },
          ImportExpression(node) {
            if (isNextLinkSource(node.source)) context.report({ node, messageId: "composition" });
          },
          ExportNamedDeclaration(node) {
            if (isNextLinkSource(node.source)) context.report({ node, messageId: "composition" });
          },
          ExportAllDeclaration(node) {
            if (isNextLinkSource(node.source)) context.report({ node, messageId: "composition" });
          },
          CallExpression(node) {
            if (
              node.callee.type === "Identifier" &&
              node.callee.name === "require" &&
              isNextLinkSource(node.arguments[0])
            )
              context.report({ node, messageId: "composition" });
          },
        };
      },
    }),
  },
});
