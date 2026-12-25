import type { StoryObj } from "@storybook/react-vite";
import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import { SWRConfig } from "swr";
import { modulesHash } from "../../../modules/modulesHash";
import wallEditorMeta from "../WallEditor.stories";

const meta = {
  ...wallEditorMeta,
  title: "Studio/WallEditor.tsx/Scripted",
  tags: ["!dev"],
  id: "app-studio-wall-editor",
};

export default meta;

let finishUpload: ((url: string) => void) | undefined;

export const ConfigureBrick: StoryObj<typeof meta> = {
  args: { fixture: "default", emptyWall: true },
  decorators: [
    (Story) => (
      <SWRConfig
        value={{
          uploadImage: () =>
            new Promise<string>((resolve) => {
              finishUpload = resolve;
            }),
        }}
      >
        <Story />
      </SWRConfig>
    ),
  ],
  beforeEach: () => {
    finishUpload = undefined;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const heading = await canvas.findByRole("heading", { name: "Images" }, { timeout: 10000 });
    expect(heading).toBeVisible();
    const section = heading.closest("section");
    if (!section) throw new Error("Missing Image section");
    // The looping carousel renders extra copies with tabIndex -1.
    const choice = { selector: 'button:not([tabindex="-1"])' };
    const images = within(section);
    await waitFor(() => expect(images.getByLabelText("Choose Image", choice)).toBeVisible());
    expect(images.getByLabelText("Choose Image with caption", choice)).toBeVisible();
    expect(images.getByLabelText("Choose Image Carousel", choice)).toBeVisible();
    expect(modulesHash.image.previewStates?.captionless).toEqual(
      expect.objectContaining({ caption: "" }),
    );
    expect(modulesHash.image.previewStates?.captioned).toEqual(
      expect.objectContaining({ caption: "White Bay Power Station" }),
    );
    const plainPreview = images
      .getByLabelText("Choose Image", choice)
      .closest<HTMLElement>("[data-catalog-module-id]");
    const captionedPreview = images
      .getByLabelText("Choose Image with caption", choice)
      .closest<HTMLElement>("[data-catalog-module-id]");
    if (!plainPreview || !captionedPreview) throw new Error("Missing Image previews");
    expect(within(plainPreview).queryByText("White Bay Power Station")).toBeNull();
    expect(within(captionedPreview).getByText("White Bay Power Station")).toBeVisible();
    const githubSection = canvas.getByRole("heading", { name: "GitHub" }).closest("section");
    if (!githubSection) throw new Error("Missing GitHub section");
    const github = within(githubSection);
    await waitFor(() => expect(github.getByLabelText("Choose GitHub Activity", choice)).toBeVisible());
    expect(github.getByLabelText("Choose GitHub Profile", choice)).toBeVisible();
    expect(github.getByLabelText("Choose GitHub Repo", choice)).toBeVisible();

    await userEvent.click(canvas.getByRole("tab", { name: "Music" }));
    await waitFor(() => expect(canvas.queryByRole("heading", { name: "Images" })).toBeNull());
    await userEvent.click(canvas.getByRole("tab", { name: "All" }));
    await userEvent.click(canvas.getByLabelText("Choose Round Image", choice));
    const round = canvas.getByRole("checkbox", { name: "Round" });
    const roundCaption = canvas.getByRole("textbox", { name: "Caption" });
    expect(round).toBeChecked();
    expect(roundCaption).toBeVisible();
    expect(roundCaption).toBeDisabled();
    expect(canvas.getByRole("textbox", { name: "Alt text" })).toHaveValue("");
    expect(canvas.getByText("Complete the configuration before dragging.")).toBeVisible();
    await userEvent.click(round);
    expect(roundCaption).toBeEnabled();
    await userEvent.type(roundCaption, "A caption");
    expect(round).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(canvas.getByRole("button", { name: "Back" }));
    await userEvent.click(canvas.getByLabelText("Choose Image with caption", choice));
    expect(canvas.getByText("Complete the configuration before dragging.")).toBeVisible();
    expect(
      canvasElement.querySelector('[data-catalog-module-id="image"][draggable="true"]'),
    ).toBeNull();
    const imageSource = canvasElement.querySelector<HTMLElement>(
      '[data-catalog-module-id="image"]',
    );
    if (!imageSource) throw new Error("Missing configured Image preview");
    await userEvent.type(canvas.getByLabelText("Caption"), "A live caption");
    await userEvent.click(canvas.getByRole("button", { name: /^Image(?: Image)?$/ }));
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", {
      name: "Image",
    });
    const file = new File(
      [
        Uint8Array.from(
          atob(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nmN8AAAAASUVORK5CYII=",
          ),
          (character) => character.charCodeAt(0),
        ),
      ],
      "fixture.png",
      { type: "image/png" },
    );
    await userEvent.upload(within(dialog).getByLabelText("Choose image"), file);
    const crop = await within(dialog).findByAltText("Crop preview");
    fireEvent.load(crop);
    await userEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    expect(within(dialog).getByRole("button", { name: "Uploading…" })).toBeDisabled();
    expect(imageSource).not.toHaveAttribute("draggable", "true");
    if (finishUpload === undefined) throw new Error("Upload did not start");
    // A completed upload returns an HTTP(S) URL for the saved image.
    finishUpload(new URL("/favicon.svg", canvasElement.ownerDocument.baseURI).href);
    await waitFor(() =>
      expect(
        within(canvasElement.ownerDocument.body).queryByRole("dialog", { name: "Image" }),
      ).toBeNull(),
    );
    await waitFor(() => expect(within(imageSource).getByText("A live caption")).toBeVisible());
    expect(imageSource).not.toHaveAttribute("draggable", "true");
    const alt = canvas.getByLabelText("Alt text");
    await userEvent.type(alt, "A tiny image");
    expect(imageSource).not.toHaveAttribute("draggable", "true");
    fireEvent.blur(alt);
    await waitFor(() => expect(imageSource).toHaveAttribute("draggable", "true"));
    expect(within(imageSource).getByAltText("A tiny image")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: /^Image(?: Image)?$/ }));
    expect(imageSource).not.toHaveAttribute("draggable", "true");
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole("button", { name: "Cancel" }),
    );
    await waitFor(() => expect(imageSource).toHaveAttribute("draggable", "true"));
    await userEvent.click(canvas.getByRole("button", { name: "Back" }));
    const swatchButton = canvas.getByRole("button", { name: "Choose Swatch and Icon" });
    const swatchPreview = swatchButton.closest("[data-catalog-module-id]");
    const sampledColor = swatchPreview?.querySelector<HTMLElement>(".brick-content > [style]")
      ?.style.backgroundColor;
    const sampledIcon = swatchPreview?.querySelector("img")?.getAttribute("src");
    if (!sampledColor || !sampledIcon) throw new Error("Missing sampled Swatch content");
    fireEvent.click(swatchButton);
    await canvas.findByText("Configure Swatch and Icon");
    const source = canvasElement.querySelector<HTMLElement>(
      '[data-catalog-module-id="swatch-and-icon"]',
    );
    if (!source) throw new Error("Missing configured Swatch preview");
    await waitFor(() => expect(source.getAttribute("draggable")).toBe("true"));
    expect(
      source.querySelector<HTMLElement>(".brick-content > [style]")?.style.backgroundColor,
    ).toBe(sampledColor);
    expect(source.querySelector("img")?.getAttribute("src")).toBe(sampledIcon);
    const cancelled = new DataTransfer();
    fireEvent.dragStart(source, { dataTransfer: cancelled });
    fireEvent.dragEnd(source, { dataTransfer: cancelled });
    expect(canvas.getByText("Configure Swatch and Icon")).toBeVisible();
    const wall = canvasElement.querySelector<HTMLElement>(".wall-editor");
    if (!wall) throw new Error("Missing empty Wall");
    const bounds = wall.getBoundingClientRect();
    const dataTransfer = new DataTransfer();
    fireEvent.dragStart(source, { dataTransfer });
    fireEvent.dragOver(wall, {
      dataTransfer,
      clientX: bounds.left + bounds.width / 2,
      clientY: bounds.top + bounds.height / 2,
    });
    await waitFor(() => expect(wall.querySelector(".wall-shadow-placeholder")).not.toBeNull());
    fireEvent.drop(wall, {
      dataTransfer,
      clientX: bounds.left + bounds.width / 2,
      clientY: bounds.top + bounds.height / 2,
    });
    fireEvent.dragEnd(source, { dataTransfer });
    await waitFor(() => expect(canvas.getByRole("heading", { name: "Images" })).toBeVisible());
    expect(wall.querySelector("[data-wall-placement-id]")).not.toBeNull();
  },
};
