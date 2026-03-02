import { test, expect } from "@playwright/test";
import { createHash } from "crypto";

/** Base64url encode a string (no padding). */
function b64url(str: string): string {
  return Buffer.from(str)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Compute 6-char checksum of a base64url payload. */
function checksum(payload: string): string {
  return createHash("sha256").update(payload).digest("hex").slice(0, 6);
}

/** Build a SecureSign URL fragment with checksum. */
function buildFragment(format: string, payload: object): string {
  const json = JSON.stringify(payload);
  const encoded = b64url(json);
  const cs = checksum(encoded);
  return `#${format}/${encoded}.${cs}`;
}

// ─── Test Data ───────────────────────────────────────────────

const EIP712_PAYLOAD = {
  primaryType: "Order",
  types: {
    EIP712Domain: [
      { name: "name", type: "string" },
      { name: "chainId", type: "uint256" },
    ],
    Order: [
      { name: "maker", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "side", type: "uint8" },
    ],
  },
  domain: { name: "TestExchange", chainId: 137 },
  message: {
    maker: "0xB92FCCCc63893856Da2a445d861f0942788D6479",
    amount: "2000000",
    side: "0",
  },
};

const TX_APPROVE_PAYLOAD = {
  to: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
  data: "0x095ea7b3000000000000000000000000C5d563A36AE78145C45a50134d48A1215220f80a00000000000000000000000000000000000000000000000000000000ffffffff",
  value: "0x0",
  chainId: 137,
};

const TX_TRANSFER_PAYLOAD = {
  to: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174",
  data: "0xa9059cbb000000000000000000000000d8dA6BF26964aF9D7eEd9e03E53415D37aA9604500000000000000000000000000000000000000000000000000000000000f4240",
  chainId: 137,
};

const TX_UNKNOWN_PAYLOAD = {
  to: "0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E",
  data: "0xdeadbeef0000000000000000000000000000000000000000000000000000000000000001",
  chainId: 137,
};

const TX_VALUE_PAYLOAD = {
  to: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045",
  value: "0x2386F26FC10000",
  chainId: 11155111,
};

// ─── Landing / Compose ───────────────────────────────────────

test.describe("Landing page", () => {
  test("shows compose UI with format tabs and paired demos", async ({ page }) => {
    await page.goto("/securesign.html");
    await expect(page.locator(".hero-title")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Create URL" })).toBeVisible();
    await expect(page.locator('[data-tab="712"]')).toBeVisible();
    await expect(page.locator('[data-tab="tx"]')).toBeVisible();
    await expect(page.locator('[data-tab="712"]')).toHaveClass(/active/);
    // 3 paired demos (EIP-712, Personal Message, Transaction), each with sign + verify half
    await expect(page.locator(".demo-pair")).toHaveCount(3);
    await expect(page.locator(".demo-half")).toHaveCount(6);
  });

  test("explainer is open by default on landing", async ({ page }) => {
    await page.goto("/securesign.html");
    const details = page.locator("#explainer");
    await expect(details).toHaveAttribute("open", "");
  });

  test("compose 712: validates empty input", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.click("#compose-btn");
    await expect(page.locator("#compose-error")).toBeVisible();
    await expect(page.locator("#compose-error")).toContainText("Paste EIP-712 JSON");
  });

  test("compose 712: rejects invalid JSON", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.fill("#compose-input-712", "{bad json");
    await page.click("#compose-btn");
    await expect(page.locator("#compose-error")).toContainText("Invalid JSON");
  });

  test("compose 712: rejects non-EIP712 JSON", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.fill("#compose-input-712", '{"foo": "bar"}');
    await page.click("#compose-btn");
    await expect(page.locator("#compose-error")).toContainText("Missing required EIP-712 fields");
  });

  test("compose 712: generates valid URL", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.fill("#compose-input-712", JSON.stringify(EIP712_PAYLOAD));
    await page.click("#compose-btn");
    await expect(page.locator("#compose-result")).toBeVisible();
    const url = await page.locator("#compose-url").textContent();
    expect(url).toContain("#712/");
    // Should have checksum (6 chars after last dot)
    expect(url).toMatch(/\.[0-9a-f]{6}$/);
  });

  test("compose tx: tab switching works", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.click('[data-tab="tx"]');
    await expect(page.locator('[data-tab="tx"]')).toHaveClass(/active/);
    await expect(page.locator("#compose-tx")).toBeVisible();
    await expect(page.locator("#compose-712")).toBeHidden();
  });

  test("compose tx: validates empty address", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.click('[data-tab="tx"]');
    await page.click("#compose-btn");
    await expect(page.locator("#compose-error")).toContainText("valid contract address");
  });

  test("compose tx: generates valid URL", async ({ page }) => {
    await page.goto("/securesign.html");
    await page.click('[data-tab="tx"]');
    await page.fill("#tx-to", "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174");
    await page.fill("#tx-data", "0x095ea7b3");
    await page.click("#compose-btn");
    await expect(page.locator("#compose-result")).toBeVisible();
    const url = await page.locator("#compose-url").textContent();
    expect(url).toContain("#tx/");
    expect(url).toMatch(/\.[0-9a-f]{6}$/);
  });
});

// ─── EIP-712 Rendering ──────────────────────────────────────

test.describe("EIP-712 format", () => {
  test("renders domain and message sections", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    await expect(page.locator(".format-label")).toContainText("EIP-712 Typed Data");
    await expect(page.getByRole("heading", { name: "Domain" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Message/ })).toBeVisible();
  });

  test("renders chain name", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    await expect(page.locator("text=Polygon")).toBeVisible();
  });

  test("renders maker address truncated", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    // renderAddress: slice(0,8)=0xB92FCC + ... + slice(-6)=8D6479
    await expect(page.locator("text=0xB92FCC...8D6479")).toBeVisible();
  });

  test("renders amount with USDC hint", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    await expect(page.locator("text=2 USDC")).toBeVisible();
  });

  test("renders side as BUY", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    await expect(page.locator("text=BUY")).toBeVisible();
  });

  test("shows connect section", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    // Wait for wallet picker render (100ms setTimeout in app)
    await page.waitForTimeout(200);
    await expect(page.locator("#connect-section")).toBeVisible();
  });
});

// ─── Transaction Rendering ───────────────────────────────────

test.describe("Transaction format", () => {
  test("shows warning banner", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_APPROVE_PAYLOAD));
    await expect(page.locator(".tx-warning")).toBeVisible();
    await expect(page.locator(".tx-warning")).toContainText("real transaction");
    await expect(page.locator(".tx-warning")).toContainText("Polygon");
  });

  test("shows format label", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_APPROVE_PAYLOAD));
    await expect(page.locator(".format-label")).toContainText("Transaction");
  });

  test("decodes approve() function call", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_APPROVE_PAYLOAD));
    await expect(page.locator(".fn-name")).toContainText("approve()");
    await expect(page.locator(".fn-decode td.field-name", { hasText: "spender" })).toBeVisible();
    await expect(page.locator(".fn-decode td.field-name", { hasText: "amount" })).toBeVisible();
  });

  test("shows USDC.e label on to address", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_APPROVE_PAYLOAD));
    // USDC.e appears as label on the to address and in the amount hint
    await expect(page.locator(".section .hint", { hasText: "USDC.e" }).first()).toBeVisible();
  });

  test("decodes transfer() function call", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_TRANSFER_PAYLOAD));
    await expect(page.locator(".fn-name")).toContainText("transfer()");
  });

  test("shows raw calldata for unknown function", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_UNKNOWN_PAYLOAD));
    await expect(page.locator(".hint", { hasText: "Unknown function" })).toBeVisible();
    await expect(page.locator("code", { hasText: "0xdeadbeef" })).toBeVisible();
  });

  test("shows value for ETH transfer", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_VALUE_PAYLOAD));
    await expect(page.locator(".tx-warning strong", { hasText: "Sepolia" })).toBeVisible();
    await expect(page.locator("td.field-name", { hasText: "value" })).toBeVisible();
  });

  test("sign button says Send Transaction", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("tx", TX_APPROVE_PAYLOAD));
    await expect(page.locator("#sign-btn")).toContainText("Send Transaction");
  });
});

// ─── Checksum & Error Handling ───────────────────────────────

test.describe("Checksum validation", () => {
  test("valid checksum renders normally", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    await expect(page.locator(".format-label")).toBeVisible();
    await expect(page.locator(".error")).not.toBeVisible();
  });

  test("garbled checksum shows error", async ({ page }) => {
    const encoded = b64url(JSON.stringify(EIP712_PAYLOAD));
    await page.goto(`/securesign.html#712/${encoded}.abcdef`);
    await expect(page.locator(".error")).toBeVisible();
    await expect(page.locator(".error")).toContainText("checksum mismatch");
  });

  test("old URL without checksum still works", async ({ page }) => {
    const encoded = b64url(JSON.stringify(EIP712_PAYLOAD));
    await page.goto(`/securesign.html#712/${encoded}`);
    await expect(page.locator(".format-label")).toBeVisible();
    await expect(page.locator(".error")).not.toBeVisible();
  });

  test("truncated payload shows decode error", async ({ page }) => {
    await page.goto("/securesign.html#712/eyJhbGciOiJI.abc123");
    await expect(page.locator(".error")).toBeVisible();
  });

  test("unsupported format shows error", async ({ page }) => {
    const encoded = b64url("{}");
    const cs = checksum(encoded);
    await page.goto(`/securesign.html#999/${encoded}.${cs}`);
    await expect(page.locator(".error")).toContainText("Unsupported format");
  });

  test("invalid JSON shows error", async ({ page }) => {
    const encoded = b64url("{bad json");
    const cs = checksum(encoded);
    await page.goto(`/securesign.html#712/${encoded}.${cs}`);
    await expect(page.locator(".error")).toContainText("not valid JSON");
  });

  test("valid JSON but invalid EIP-712 shows error", async ({ page }) => {
    const encoded = b64url('{"foo":"bar"}');
    const cs = checksum(encoded);
    await page.goto(`/securesign.html#712/${encoded}.${cs}`);
    await expect(page.locator(".error")).toContainText("Invalid EIP-712");
  });

  test("valid JSON but invalid tx shows error", async ({ page }) => {
    const encoded = b64url('{"foo":"bar"}');
    const cs = checksum(encoded);
    await page.goto(`/securesign.html#tx/${encoded}.${cs}`);
    await expect(page.locator(".error")).toContainText("Invalid Transaction payload");
  });
});

// ─── Explainer ───────────────────────────────────────────────

test.describe("Explainer", () => {
  test("toggle works on signing page", async ({ page }) => {
    await page.goto("/securesign.html" + buildFragment("712", EIP712_PAYLOAD));
    const details = page.locator("#explainer");
    // Closed by default on signing pages
    await expect(details).not.toHaveAttribute("open", "");
    await page.click("#explainer summary");
    await expect(details).toHaveAttribute("open", "");
  });

  test("toggle works on error page", async ({ page }) => {
    await page.goto("/securesign.html#712/broken.abcdef");
    const details = page.locator("#explainer");
    await page.click("#explainer summary");
    await expect(details).toHaveAttribute("open", "");
  });

  test("integration guide is visible when open", async ({ page }) => {
    await page.goto("/securesign.html");
    await expect(page.locator("text=Integration Guide")).toBeVisible();
    await expect(page.locator("text=For AI agents:").first()).toBeVisible();
  });
});
