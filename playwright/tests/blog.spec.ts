import { expect, test } from "../fixtures";

test.describe("test-pyramid", () => {
  test("AC-12: /blog paginates the fixture posts and page 3 shows Post 13", async ({
    page,
  }) => {
    await page.goto("/blog");
    const titles = page.locator("#blog-posts h5");
    await expect(titles).toHaveCount(6);
    await expect(titles.first()).toHaveText("Post 1");

    await page.getByRole("button", { name: "3", exact: true }).click();
    await expect(titles).toHaveText(["Post 13"]);
    await expect(page).toHaveURL(/\/blog\?page=3$/);
  });
});
