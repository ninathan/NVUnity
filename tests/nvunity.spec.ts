import { expect, test } from "@playwright/test";

const emptyReservations = { reservations: [] };

async function openKiosk(page: import("@playwright/test").Page) {
  await page.route("**/api/reservations", async (route) => {
    if (route.request().method() === "GET") {
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(emptyReservations) });
      return;
    }
    await route.continue();
  });
  await page.goto("/");
  await page.waitForFunction(() =>
    performance.getEntriesByType("resource").some((entry) => entry.name.includes("_next/static") && entry.name.includes(".js")),
  );
  await expect(page.getByRole("heading", { name: "Welcome to NVUnity" })).toBeVisible();
}

test("ATC-001: Public kiosk displays the NVUnity welcome screen", async ({ page }) => {
  await openKiosk(page);
  await expect(page.getByRole("heading", { name: "Welcome to NVUnity" })).toBeVisible();
  await expect(page.getByText("Northview II Homeowners Association")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reserve Facilities" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Validate QR Code" })).toBeVisible();
  await page.screenshot({ path: "test-results/screenshots/ATC-001-kiosk-welcome.png", fullPage: true });
});

test("ATC-002: Public kiosk exposes the reservation workflow entry point", async ({ page }) => {
  await openKiosk(page);
  await expect(page.getByRole("button", { name: "Reserve Facilities" })).toBeEnabled();
  await expect(page.getByText("Reserve community facilities, choose an available time, and submit your booking request in one place.")).toBeVisible();
  await page.screenshot({ path: "test-results/screenshots/ATC-002-reservation-entry-point.png", fullPage: true });
});

test("ATC-003: Public kiosk exposes QR validation entry point", async ({ page }) => {
  await openKiosk(page);
  await expect(page.getByRole("button", { name: "Validate QR Code" })).toBeEnabled();
  await page.screenshot({ path: "test-results/screenshots/ATC-003-qr-validation-entry-point.png", fullPage: true });
});

test("ATC-004: Reservation validation page explains that a missing code is invalid", async ({ page }) => {
  await page.goto("/reservation/validate");
  await expect(page.getByText("Reservation code is missing.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to kiosk" })).toBeVisible();
  await page.screenshot({ path: "test-results/screenshots/ATC-004-missing-reservation-code.png", fullPage: true });
});

test("ATC-005: Staff login presents the protected portal form", async ({ page }) => {
  await page.goto("/AdminPage/AdminLogin");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByLabel("Email Address")).toHaveAttribute("type", "email");
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: /Sign In to Dashboard/ })).toBeVisible();
  await page.screenshot({ path: "test-results/screenshots/ATC-005-staff-login-form.png", fullPage: true });
});
