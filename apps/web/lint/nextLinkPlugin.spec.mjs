import { Linter } from "eslint";
import { expect, it } from "vitest";

import qrk from "./nextLinkPlugin.mjs";

it.each([
  [
    '<Action {...props} nativeButton={false} render={<Link href="/" role="link" />}>Home</Action>',
    0,
  ],
  ['<UnderlinedLink asChild><Link href="/">Home</Link></UnderlinedLink>', 0],
  ['<Link href="/">Home</Link>', 1],
  ['<Action render={<Link href="/" role="link" />}>Home</Action>', 1],
  ['<Action nativeButton={false} render={<Link href="/" />}>Home</Action>', 1],
  ['<Action nativeButton={false} render={<Link href="/" role="link" />} {...props} />', 1],
  ['<Other nativeButton={false} render={<Link href="/" role="link" />} />', 1],
  ['<Action asChild><Link href="/">Home</Link></Action>', 1],
  ['<UnderlinedLink><Link href="/">Home</Link></UnderlinedLink>', 1],
])("checks Next link composition in %s", (jsx, count) => {
  const messages = new Linter().verify(
    `import Link from "next/link";
     import { Button as Action } from "@qrk.sh/bricks/components/button";
     import { UnderlinedLink } from "@/components/UnderlinedLink";
     const example = ${jsx};`,
    {
      languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { qrk },
      rules: { "qrk/next-link-composition": "error" },
    },
  );
  expect(messages.map((message) => message.ruleId)).toEqual(
    Array(count).fill("qrk/next-link-composition"),
  );
});
