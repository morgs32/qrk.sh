// Each of these packages or generated catalogs ships as one module. All other
// preview chunks keep Vite's 500 kB warning, even if they contain one of these.
const singleModuleLimitsKB = [
  { suffix: "/storybook/dist/preview/runtime.js", limit: 850 },
  { suffix: "/axe-core/axe.js", limit: 600 },
  { suffix: "/elkjs/lib/elk.bundled.js", limit: 1500 },
  { suffix: "/mapbox-gl/dist/mapbox-gl.js", limit: 1900 },
  { suffix: "/swatchAndIcon/catalog/materialSymbols.ts", limit: 2000 },
];
const maxLimitKB = Math.max(...singleModuleLimitsKB.map(({ limit }) => limit));

export const storybookBuild = {
  chunkSizeWarningLimit: maxLimitKB,
  rolldownOptions: {
    plugins: [
      {
        name: "storybook-chunk-budgets",
        generateBundle(
          this: { warn(message: string): void },
          _options: unknown,
          bundle: Record<string, { fileName: string; code?: string; moduleIds?: string[] }>,
        ) {
          for (const { fileName, code, moduleIds } of Object.values(bundle)) {
            if (!code || !moduleIds) continue;
            const bytes = Buffer.byteLength(code);
            // Vite reports everything over the largest limit.
            if (bytes <= 500_000 || bytes > maxLimitKB * 1000) continue;
            const budget =
              moduleIds.length === 1
                ? singleModuleLimitsKB.find(({ suffix }) => moduleIds[0].endsWith(suffix))
                : undefined;
            const limit = budget?.limit ?? 500;
            if (bytes > limit * 1000) {
              this.warn(`${fileName} exceeds ${limit} kB (${bytes} bytes)`);
            }
          }
        },
      },
    ],
    output: {
      codeSplitting: {
        groups: [
          { name: "storybook-runtime", test: /\/storybook\/dist\/preview\/runtime\.js$/ },
          { name: "diagram-layout", test: /\/elkjs\/lib\/elk\.bundled\.js$/ },
          { name: "effect", test: /\/node_modules\/effect\// },
          { name: "storage", test: /\/node_modules\/(@livestore\/wa-sqlite|drizzle-orm)\// },
          { name: "zerospin", test: /\/node_modules\/@zerospin\// },
          { name: "prosemirror", test: /\/node_modules\/prosemirror-/ },
          { name: "markdown", test: /\/node_modules\/(parse5|mdast-util-[^/]+)\// },
          { name: "base-ui", test: /\/node_modules\/@base-ui\// },
          { name: "motion", test: /\/node_modules\/(framer-motion|motion-dom)\// },
          { name: "bricks", test: /\/apps\/bricks\/src\/modules\/[^/]+\/definition\// },
          { name: "code-editor", test: /\/node_modules\/@codemirror\/(view|state)\// },
          { name: "rich-text", test: /\/node_modules\/@prosekit\// },
          { name: "markdown-core", test: /\/node_modules\/@meowdown\/core\/dist\/index\.js$/ },
          { name: "article", test: /\/node_modules\/@meowdown\/react\/dist\/index\.js$/ },
          { name: "json-render", test: /\/node_modules\/@json-render\// },
          { name: "brick-views", test: /\/apps\/app\/modules\/modulesHash\.ts$/ },
        ],
      },
    },
  },
};
