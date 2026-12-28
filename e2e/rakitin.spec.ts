import { expect, test } from "@playwright/test";

function attachConsoleErrorGuard(page: import("@playwright/test").Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      // Ignore offline/network probe errors if API key is unset in local/CI env
      if (!txt.includes("/api/ai-guide") && !txt.includes("status of 503")) {
        errors.push(`console.error: ${txt}`);
      }
    }
  });
  return errors;
}

test.describe("Rakit.in Core Desktop E2E", () => {
  test("1. Katalog Misi loads cleanly in Light & Dark mode without errors", async ({
    page,
  }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: /RAKIT\. UJI\. PAHAMI\./i })
    ).toBeVisible();
    await expect(page.getByText(/BAB 1/i).first()).toBeVisible();
    await expect(page.getByText(/BAB 4/i).first()).toBeVisible();

    // Toggle theme (Light <-> Dark)
    const themeToggle = page
      .locator('[aria-label="Kontrol Tema Menu Utama"] button')
      .first();
    await expect(themeToggle).toBeVisible();
    await themeToggle.click();
    await page.waitForTimeout(200);
    await themeToggle.click();

    expect(errors).toEqual([]);
  });

  test("2. Misi 1.01 opens cleanly and Uji Rangkaian returns structured feedback", async ({
    page,
  }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/?mode=quest&id=q1-1-led-aman");

    await expect(
      page.getByRole("heading", { name: /Menyalakan LED dengan Aman/i })
    ).toBeVisible();
    const testBtn = page.getByRole("button", { name: /Uji Rangkaian/i }).first();
    await expect(testBtn).toBeVisible();
    await testBtn.click();

    // Starter circuit is incomplete, so validation feedback should appear cleanly
    await expect(page.getByText(/Batas Kesalahan 1\/3|Belum|Gagal/i).first()).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("3. Lab Bebas Code Editor verifies, runs & stops sketch cleanly", async ({
    page,
  }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/?mode=sandbox");

    // Open Code Editor drawer
    const codeBtn = page.getByRole("button", { name: "Toggle Code Editor" });
    await expect(codeBtn).toBeVisible();
    await codeBtn.click();

    await expect(page.getByText("CODE EDITOR (.INO)")).toBeVisible();
    await expect(page.locator('[data-mcu-code-editor="codemirror"]')).toBeVisible();

    // Verify default Arduino Uno sketch
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page.getByText(/Verify lolos/i)).toBeVisible();

    // Run then Stop sketch cleanly
    const runBtn = page.locator('[data-code-run-btn="true"]');
    await runBtn.click();
    await expect(runBtn).toContainText("Stop");
    await page.waitForTimeout(400);
    await runBtn.click();
    await expect(runBtn).toContainText("Run");

    expect(errors).toEqual([]);
  });

  test("4. URL & History sync survives reload (F5) and browser Back returns to Katalog", async ({
    page,
  }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /RAKIT\. UJI\. PAHAMI\./i })
    ).toBeVisible();

    // Navigate into Misi 1.04 via its Mulai Misi button
    await page
      .locator("article", { hasText: /Pembagi Tegangan & Buzzer/i })
      .getByRole("button", { name: /Mulai Misi/i })
      .click();
    await expect(page).toHaveURL(/mode=quest&id=q1-4-potensiometer-buzzer/);

    // Reload (F5) must preserve active mission without hydration errors
    await page.reload();
    await expect(page).toHaveURL(/mode=quest&id=q1-4-potensiometer-buzzer/);
    await expect(page.getByText(/Pembagi Tegangan & Buzzer/i).first()).toBeVisible();

    // Browser Back must return to Katalog
    await page.goBack();
    await expect(
      page.getByRole("heading", { name: /RAKIT\. UJI\. PAHAMI\./i })
    ).toBeVisible();

    expect(errors).toEqual([]);
  });

  test("5. AI Tutor renders stacked vertical KaTeX fractions for formulas", async ({
    page,
  }) => {
    const errors = attachConsoleErrorGuard(page);
    // Force instant deterministic CBM Offline fallback so KaTeX formula rendering is verified without external API keys
    await page.route("**/api/ai-guide", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ fallback: true, reason: "NO_API_KEY" }),
      })
    );
    await page.goto("/?mode=sandbox");

    const tutorBtn = page.getByRole("button", { name: "Toggle Panel Tutor AI" });
    await expect(tutorBtn).toBeVisible();
    await tutorBtn.click();

    await expect(page.getByText("TUTOR AI")).toBeVisible();
    await page.getByRole("button", { name: "Rumus resistor LED" }).click();

    // KaTeX stacked vertical fraction (.katex .mfrac) must render in the tutor reply
    await expect(
      page.locator('[data-tutor-math="block"] .katex .mfrac').first()
    ).toBeVisible({ timeout: 10_000 });

    expect(errors).toEqual([]);
  });
});
