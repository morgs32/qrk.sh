import { textV1 } from "../src/modules/text/definition/textV1";
import { articleV1 } from "../src/modules/article/definition/articleV1";
import { generateSpec } from "./generateSpec";

afterEach(() => vi.restoreAllMocks());

const articleRequest = {
  env: { OPENAI_API_KEY: "test-key" },
  moduleId: "article",
  prompt: "Show the article",
  state: {},
  currentSpec: null,
};

it.each([
  ["Row", { gap: 8 }, "gap"],
  ["Column", { gap: "2" }, "gap"],
  ["Row", {}, "gap"],
  ["Row", { gap: { $cond: true, $then: 2, $else: 4 } }, "gap"],
  ["Column", { gap: 4, gutter: 2 }, "gutter"],
  ["Row", { gap: { $state: "/spacing", fallback: 4 } }, "gap"],
])("reports the invalid %s prop in %j", async (type, properties, property) => {
  const candidate = { root: "content-band", elements: { "content-band": { type, props: properties } } };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(candidate) } }],
  }));

  const result = await generateSpec(articleRequest);

  expect(result).toMatchObject({ _tag: "Left", left: { code: "invalid-generated-spec" } });
  expect(result.left.message).toContain("content-band");
  expect(result.left.message).toContain(type);
  expect(result.left.message).toContain(property);
});

it.each([
  ["ArticleBrick", { title: "A", subtitle: "", content: null }, "header", true],
  ["ArticleBrick", { title: "A", subtitle: "", content: null }, "header", false],
  ["Row", { gap: 2 }, "default", false],
])("rejects %s with props %j and named slot %s when visible is %s", async (type, props, slot, visible) => {
  const candidate = {
    root: "a",
    elements: {
      a: { type, props, slots: { [slot]: ["b"] }, visible: { $state: "/showA" } },
      b: { type: "ArticleBrick", props: { title: "B", subtitle: "", content: null } },
    },
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(candidate) } }],
  }));

  const result = await generateSpec({ ...articleRequest, state: { showA: visible } });

  expect(result).toMatchObject({
    _tag: "Left",
    left: { code: "invalid-generated-spec", message: expect.stringContaining(`a (${type}).slots.${slot}`) },
  });
});

it.each([[2, 4], [4, 2]])("accepts numeric Row gap %i and Column gap %i", async (rowGap, columnGap) => {
  const candidate = {
    root: "outer",
    elements: {
      outer: { type: "Row", props: { gap: rowGap }, children: ["inner"] },
      inner: { type: "Column", props: { gap: columnGap } },
    },
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(candidate) } }],
  }));

  const result = await generateSpec(articleRequest);

  expect(result._tag).toBe("Right");
  expect(result.right.elements).toMatchObject({
    outer: { props: { gap: rowGap, className: null } },
    inner: { props: { gap: columnGap, alignItems: null } },
  });
});

it.each([
  ["hidden footer with a missing value", false, {}, { $state: "/spacing" }, "Right"],
  ["hidden footer with malformed instructions", false, {}, { $state: 8 }, "Left"],
  ["visible footer with a missing value", true, {}, { $state: "/spacing" }, "Left"],
  ["visible footer with unsupported spacing", true, { spacing: 8 }, { $state: "/spacing" }, "Left"],
  ["visible footer with supported spacing", true, { spacing: 4 }, { $state: "/spacing" }, "Right"],
])("checks a %s", async (_description, showFooter, state, gap, expected) => {
  const row = {
    type: "Row",
    props: { gap },
    on: { press: { action: "refresh" } },
    watch: { "/spacing": { action: "refresh" } },
  };
  const candidate = {
    root: "shell",
    elements: {
      shell: { type: "BrickShell", props: {}, children: ["footer"] },
      footer: { type: "BrickFooter", props: {}, visible: { $state: "/showFooter" }, children: ["counts"] },
      counts: row,
    },
    state: { spacing: 4 },
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(candidate) } }],
  }));

  const result = await generateSpec({ ...articleRequest, state: { ...state, showFooter } });

  expect(result._tag).toBe(expected);
  if (expected === "Right") {
    expect(result.right).toMatchObject(candidate);
  } else {
    expect(result.left.code).toBe("invalid-generated-spec");
    expect(result.left.message).toContain("counts");
    expect(result.left.message).toContain("Row");
    expect(result.left.message).toContain("gap");
  }
});

it("fills omitted Article content and rejects a patch that binds it to missing data", async () => {
  const properties = { title: "Hello", subtitle: "" };
  const candidate = { root: "story", elements: { story: { type: "ArticleBrick", props: properties } } };
  const provider = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(candidate) } }],
  }));

  const omitted = await generateSpec(articleRequest);
  expect(omitted._tag).toBe("Right");
  expect(omitted.right.elements.story.props).toEqual({ ...properties, content: null });

  const patch = { op: "replace", path: "/elements/story/props/content", value: { $state: "/missing" } };
  provider.mockResolvedValueOnce(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(patch) } }],
  }));
  const bound = await generateSpec({ ...articleRequest, currentSpec: omitted.right });
  expect(bound).toMatchObject({ _tag: "Left", left: { code: "invalid-generated-spec" } });
  expect(bound.left.message).toContain("story");
  expect(bound.left.message).toContain("content");
  expect(omitted.right.elements.story.props.content).toBeNull();
});

it.each([
  ["an empty calendar", [], "Left"],
  ["an unexpected field", [{ date: "2026-12-10", count: 1, level: 1, unexpected: true }], "Left"],
  ["a malformed date", [{ date: "Dec 10", count: 1, level: 1 }], "Left"],
  ["a leap day in a common year", [{ date: "2026-02-29", count: 1, level: 1 }], "Left"],
  ["a leap day in a leap year", [{ date: "2024-02-29", count: 1, level: 1 }], "Right"],
])("checks a bound ActivityCalendar with %s", async (_description, days, expected) => {
  const candidate = {
    root: "calendar",
    elements: { calendar: { type: "ActivityCalendar", props: { contributions: { $state: "/days" } } } },
  };
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(candidate) } }],
  }));

  const result = await generateSpec({
    ...articleRequest,
    moduleId: "github-activity",
    state: { days },
  });
  expect(result._tag).toBe(expected);
  if (expected === "Right") {
    expect(result.right).toEqual(candidate);
  } else {
    expect(result.left.code).toBe("invalid-generated-spec");
    expect(result.left.message).toContain("calendar");
    expect(result.left.message).toContain("contributions");
  }
});

it.each([
  ["an incomplete document", '{"root":"story"}', "Left"],
  ["prose without patches", "I recommend a compact layout.", "Left"],
  ["a failed patch test", '{"op":"test","path":"/root","value":"missing"}', "Left"],
  ["an empty patch stream", " \n ", "Right"],
])("handles %s without changing the current spec", async (_description, content, expected) => {
  const currentSpec = structuredClone(articleV1.defaultSpec);
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    choices: [{ finish_reason: "stop", message: { content } }],
  }));

  const result = await generateSpec({
    ...articleRequest, currentSpec, state: { title: "Hello", subtitle: "", content: null },
  });
  expect(currentSpec).toEqual(articleV1.defaultSpec);
  if (expected === "Right") {
    expect(result).toEqual({ _tag: "Right", right: currentSpec });
  } else {
    expect(result).toMatchObject({ _tag: "Left", left: { code: "invalid-generated-spec" } });
    expect(result.left.retryable).not.toBe(true);
  }
});

it("generates a spec using the Brick and Placement state namespaces", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(textV1.defaultSpec) } }],
    })),
  );
  const result = await generateSpec({
    env: { OPENAI_API_KEY: "test-key" },
    moduleId: "text",
    prompt: "Show the text",
    state: { brickState: { content: "Hello" }, placementState: { fontFamily: "sans", fontSizePx: 16 } },
    currentSpec: textV1.defaultSpec,
  });

  expect(result).toEqual({ _tag: "Right", right: textV1.defaultSpec });
  const request = JSON.parse(fetch.mock.calls[0][1].body);
  expect(request.messages[0].content).toContain("Bind Brick content under /brickState and Placement settings under /placementState");
  expect(request.messages[1].content).toContain("Hello");
});

it("retains the flat-state prompt for existing generation callers", async () => {
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify({
      choices: [{ finish_reason: "stop", message: { content: JSON.stringify(articleV1.defaultSpec) } }],
    })),
  );
  const result = await generateSpec({
    env: { OPENAI_API_KEY: "test-key" },
    moduleId: "article",
    prompt: "Show the text",
    state: { title: "Hello", subtitle: "", content: null },
    currentSpec: articleV1.defaultSpec,
  });

  expect(result).toEqual({ _tag: "Right", right: articleV1.defaultSpec });
  const request = JSON.parse(fetch.mock.calls[0][1].body);
  expect(request.messages[0].content).not.toContain("Bind Brick content under /brickState and Placement settings under /placementState");
  expect(request.messages[1].content).toContain("Hello");
});
