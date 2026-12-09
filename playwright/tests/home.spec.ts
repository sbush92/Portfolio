import { expect, test } from "../fixtures";

test("home page renders heading and social links", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByTestId("home-heading")).toContainText("Samuel Bush");
  await expect(
    page.getByText(
      "Senior IT Engineer at SecurityMetrics, Master of Computer Science",
    ),
  ).toBeVisible();

  await expect(page.getByRole("link", { name: "LinkedIn" })).toHaveAttribute(
    "href",
    // Anchored regexes, not URL strings: e2e files hold no live URLs (AC-13).
    /^https:\/\/www\.linkedin\.com\/in\/samuelbush92\/$/,
  );
  await expect(page.getByRole("link", { name: "GitHub" })).toHaveAttribute(
    "href",
    /^https:\/\/github\.com\/sbush92$/,
  );
});
