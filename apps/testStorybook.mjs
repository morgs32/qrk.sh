import { join } from "node:path";

const directory = process.argv[2];
if (!directory) throw new Error("Pass the built Storybook directory");
const { entries } = await Bun.file(join(directory, "index.json")).json();
const stories = Object.values(entries).filter(
  (entry) => entry.type === "story" && entry.tags.includes("play-fn"),
);
if (!stories.length) throw new Error(`No interaction stories found in ${directory}`);

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 0),
  async fetch(request) {
    const file = Bun.file(join(directory, new URL(request.url).pathname));
    return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 });
  },
});
const view = new Bun.WebView({
  backend: { type: "chrome", url: false },
  width: 1440,
  height: 1000,
});

const failed = [];
try {
  for (const { id } of stories) {
    try {
      console.log(`Testing ${id}`);
      const url = new URL("/iframe.html", process.env.PORTLESS_URL ?? server.url);
      url.searchParams.set("id", id);
      url.searchParams.set("viewMode", "story");
      url.searchParams.set("autoplay", "true");
      await view.navigate(url.href);

      // A fast play function can finish before navigate resolves. Read the
      // channel's recorded events, including exceptions caught by Storybook.
      const deadline = Date.now() + 30_000;
      while (true) {
        const { finished, error } = await view.evaluate(`(() => {
          const channel = window.__STORYBOOK_ADDONS_CHANNEL__;
          return {
            finished: channel?.last("storyFinished")?.[0],
            error: channel?.last("playFunctionThrewException")?.[0]
              ?? channel?.last("storyThrewException")?.[0]
              ?? channel?.last("storyErrored")?.[0]
              ?? channel?.last("unhandledErrorsWhilePlaying")?.[0]
          };
        })()`);
        if (error) throw new Error(error.message ?? JSON.stringify(error));
        if (finished?.storyId === id) {
          if (finished.status !== "success") throw new Error(JSON.stringify(finished));
          break;
        }
        if (Date.now() >= deadline) throw new Error(`${id} timed out`);
        await Bun.sleep(50);
      }
    } catch (error) {
      failed.push(id);
      console.error(`FAIL ${id}: ${error.message.slice(0, 3000)}`);
    }
  }
  if (failed.length) {
    throw new Error(`${failed.length}/${stories.length} stories failed: ${failed.join(", ")}`);
  }
  console.log(`${directory}: ${stories.length} interaction stories passed`);
} finally {
  view.close();
  server.stop(true);
}
