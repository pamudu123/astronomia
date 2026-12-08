import { expect, test, type Page } from "@playwright/test";

// A 2 by 2 red PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGM8ISfHwMDAxAAGAA0EAQijE05aAAAAAElFTkSuQmCC",
  "base64",
);

type Sent = { kind: string; message: string; email: string; lang: string; page: string; images: string[]; website: string };

/** Answers the feedback endpoint and remembers what was sent. */
async function stubFeedback(page: Page, status = 201): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.route("**/api/v1/feedback", async (route) => {
    sent.push(route.request().postDataJSON() as Sent);
    await route.fulfill(
      status === 201
        ? { status, json: { id: "11111111-1111-4111-8111-111111111111" } }
        : { status, json: { detail: "too_many" } },
    );
  });
  return sent;
}

test("the footer leads to the feedback page, which sends a message with a picture", async ({ page }) => {
  const sent = await stubFeedback(page);
  await page.goto("/en/hadahan");
  await page.getByRole("contentinfo").getByRole("link", { name: "Feedback" }).click();
  await expect(page).toHaveURL(/\/en\/feedback\?from=%2Fen%2Fhadahan$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Feedback");

  const send = page.getByRole("button", { name: "Send feedback" });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByText("Choose what your message is about.")).toBeVisible();
  await expect(page.getByText("Write your message.")).toBeVisible();
  expect(sent).toEqual([]);

  const kind = page.getByLabel("What is it about?");
  await expect(kind.locator("option")).toHaveText([
    "Choose one",
    "Something is not working",
    "A complaint",
    "A payment or an order",
    "An idea or suggestion",
    "Something else",
  ]);
  await kind.selectOption("problem");
  await page.getByLabel("Your message").fill("The chart page stays blank on my phone.");
  await page.getByLabel("Your email (optional)").fill("asha@example");
  await send.click();
  await expect(page.getByText("That email address does not look right.")).toBeVisible();
  await page.getByLabel("Your email (optional)").fill("asha@example.com");

  await page.locator('input[type="file"]').setInputFiles({ name: "screen.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Picture 1 you added" })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF") });
  await expect(page.getByText("notes.pdf is not a PNG, JPEG or WebP picture.")).toBeVisible();

  await send.click();
  await expect(page.getByRole("heading", { name: "Thank you" })).toBeVisible();
  expect(sent).toHaveLength(1);
  const [message] = sent;
  expect(message).toMatchObject({
    kind: "problem",
    message: "The chart page stays blank on my phone.",
    email: "asha@example.com",
    lang: "en",
    page: "/en/hadahan",
    website: "",
  });
  expect(message.images).toHaveLength(1);
  expect(message.images[0]).toMatch(/^data:image\/jpeg;base64,/);

  await page.getByRole("button", { name: "Send another message" }).click();
  await expect(page.getByLabel("Your message")).toHaveValue("");
});

test("a payment page's link chooses the kind, and the hourly limit is explained", async ({ page }) => {
  await stubFeedback(page, 429);
  await page.goto("/en/feedback?kind=payment");
  await expect(page.getByLabel("What is it about?")).toHaveValue("payment");
  await page.getByLabel("Your message").fill("I was charged but the report is locked.");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Several messages have been sent from here in the last hour. Please try again later.",
  );
});

test("the feedback page in Sinhala, and the way there from the privacy page", async ({ page }) => {
  await page.goto("/si/privacy");
  await expect(page.getByRole("heading", { name: "ඔබ යවන අදහස් සහ පැමිණිලි" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "අපට දන්වන්න" }).click();
  await expect(page).toHaveURL(/\/si\/feedback$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("අදහස් සහ පැමිණිලි");
  await expect(page.getByLabel("මෙය කුමක් ගැනද?")).toBeVisible();
});
