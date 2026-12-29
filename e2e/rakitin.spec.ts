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

  test("6. Wiring UX: occupied hole highlights green peers, manual waypoints & right-click cancel work cleanly", async ({
    page,
  }) => {
    const errors = attachConsoleErrorGuard(page);
    await page.goto("/?mode=sandbox");

    const svg = page.locator("#rakit-circuit-svg");
    await expect(svg).toBeVisible();

    // Compute exact screen coordinates from SVG pan/zoom transform
    const worldToScreen = async (wx: number, wy: number) => {
      return page.evaluate(
        ({ x, y }) => {
          const svgEl = document.getElementById("rakit-circuit-svg")!;
          const rect = svgEl.getBoundingClientRect();
          const g = svgEl.querySelector("g[transform]")!;
          const tf = g.getAttribute("transform") || "";
          const m = /translate\(([-\d.]+),\s*([-\d.]+)\)\s*scale\(([-\d.]+)\)/.exec(tf);
          const panX = m ? Number(m[1]) : 0;
          const panY = m ? Number(m[2]) : 0;
          const scale = m ? Number(m[3]) : 1;
          return {
            sx: rect.left + panX + x * scale,
            sy: rect.top + panY + y * scale,
          };
        },
        { x: wx, y: wy }
      );
    };

    // 1. Click empty hole a22 (world x=288+32+21*16 = 656, y=128+4*16 = 192) to start Tap-to-Connect
    const holeA22 = await worldToScreen(656, 192);
    await page.mouse.click(holeA22.sx, holeA22.sy);
    await expect(page.getByText(/Klik ruang kosong = belok/i)).toBeVisible();

    // 2. Try finishing wire onto occupied hole tp2 (occupied by w-psu-pos):
    //    must soft-reject, show green peer hole highlights, and keep pending wire alive!
    const holeTp2 = await worldToScreen(336, 144);
    await page.mouse.click(holeTp2.sx, holeTp2.sy);
    await expect(
      page.locator('[data-wire-feedback-notice="warning"]')
    ).toBeVisible();
    await expect(page.locator('[data-suggested-peer-holes="true"]')).toBeVisible();
    await expect(page.getByText(/Klik ruang kosong = belok/i)).toBeVisible();

    // 3. Click empty canvas space above breadboard (world x=656, y=84) to add a manual waypoint
    const emptyAbove = await worldToScreen(656, 84);
    await page.mouse.click(emptyAbove.sx, emptyAbove.sy);
    await expect(page.getByText(/1 · Backspace hapus/i)).toBeVisible();

    // 4. Backspace pops the waypoint without cancelling pending wire
    await page.keyboard.press("Backspace");
    await expect(page.getByText(/1 · Backspace hapus/i)).toBeHidden();
    await expect(page.getByText(/Klik ruang kosong = belok/i)).toBeVisible();

    // 5. Right-click cancels the pending wire cleanly
    await page.mouse.click(emptyAbove.sx, emptyAbove.sy, { button: "right" });
    await expect(page.getByText(/Klik ruang kosong = belok/i)).toBeHidden();

    expect(errors).toEqual([]);
  });
});
