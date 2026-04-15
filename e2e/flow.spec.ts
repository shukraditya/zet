import { test, expect } from "@playwright/test";

test("full assessment flow", async ({ page }) => {
  // Step 1: Login through candidate portal
  await page.goto("http://localhost:4001");
  await page.fill('input[type="email"]', "candidate@zet.com");
  await page.fill('input[type="password"]', "password123");
  await page.click('button[type="submit"]');
  await page.waitForURL("http://localhost:4001/dashboard");

  // Step 2: Start assessment
  await page.click("text=Start Assessment");
  await page.waitForURL(/localhost:4002/);

  // Step 3: Answer all 5 questions
  await page.waitForSelector('input[type="radio"]');
  const radios = await page.locator('input[type="radio"]').all();
  for (let i = 0; i < Math.min(5, Math.floor(radios.length / 4)); i++) {
    await radios[i * 4].check();
  }

  // Step 4: Submit
  await page.click("text=Submit Assessment");
  await expect(page.locator("text=Submitted!")).toBeVisible();

  // Step 5: Check dashboard updates (poll for a few seconds)
  await page.goto("http://localhost:4003");
  await expect.poll(
    async () => {
      const score = await page.locator("table tbody tr td:nth-child(3)").textContent();
      return score?.trim();
    },
    { timeout: 10000 }
  ).not.toBe("—");
});
