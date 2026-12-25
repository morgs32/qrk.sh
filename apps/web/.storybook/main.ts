import type { StorybookConfig } from "@storybook/react-vite";
import { mergeConfig } from "vite-plus";
import { storybookBuild } from "../../storybookBuild.js";

const config = {
  viteFinal: (config) => mergeConfig(config, { build: storybookBuild }),
  stories: ["../{components,app,library}/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs"],
  framework: {
    name: "@storybook/react-vite",
    options: {
      builder: {
        viteConfigPath: "vite.storybook.config.mts",
      },
    },
  },
} satisfies StorybookConfig;

export default config;
