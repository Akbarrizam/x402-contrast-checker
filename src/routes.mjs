// The seller's routes, as an Express router: one free route (/health) and one paid route (POST /paid). Kept apart
// from server.mjs so the tests can run them against a stand-in facilitator, without a network.
// server.mjs creates the Express app and mounts this router. Not named app.mjs or index.mjs: hosts such as Vercel
// take app.*, index.* and server.* (also under src/) as the entrypoint, and the entrypoint must import express.
//
// The route answers 400 to a body without two valid colors. The payment middleware has verified the payment by then, and it
// does not settle it because the answer is 400 or above: that is the request wasit.config.json declares invalid
// (its `reject` case), which Wasit's check X402-11 sends to prove that a refused request is not charged.
// Note: @x402/express settles every answer below 400, redirects included. Refuse with 4xx or 5xx only.
import express from "express";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { ExactStellarScheme } from "@x402/stellar/exact/server";

export const PRICE = "$0.01"; // keep it low: on mainnet the run pays it with your own funds
export const LIFETIME_SECONDS = 60; // how long a signed payment stays valid (maxTimeoutSeconds); X402-11 needs 30 to 300
export const ROUTE = "/paid";

const isHex = (value) => typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);

// Relative luminance as defined by WCAG 2.x.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function createRoutes({ facilitatorClient, network, payTo }) {
  const router = express.Router();

  // Free: Wasit waits for this address before a run (service.ready in wasit.config.json).
  router.get("/health", (_req, res) => res.json({ ok: true, network }));

  router.use(
    paymentMiddlewareFromConfig(
      {
        [`POST ${ROUTE}`]: {
          accepts: { scheme: "exact", price: PRICE, network, payTo, maxTimeoutSeconds: LIFETIME_SECONDS },
        },
      },
      facilitatorClient,
      [{ network, server: new ExactStellarScheme() }],
    ),
  );

  // Paid. A WCAG 2.x color contrast check; a request with invalid colors gets 400 and is not charged.
  router.post(ROUTE, express.json({ limit: "16kb" }), (req, res) => {
    const { foreground, background } = req.body ?? {};
    if (!isHex(foreground) || !isHex(background)) {
      return res.status(400).json({ error: "foreground and background are required hex colors such as #1a1a1a" });
    }
    const [hi, lo] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    return res.json({
      foreground,
      background,
      ratio: Math.floor(ratio * 100) / 100,
      aa: { normalText: ratio >= 4.5, largeText: ratio >= 3 },
      aaa: { normalText: ratio >= 7, largeText: ratio >= 4.5 },
      network,
    });
  });

  // A body that is not JSON, or too large, gets a short JSON error (no stack trace). An error answer is never settled.
  router.use((error, _req, res, _next) => {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
    res.status(status).json({ error: status === 500 ? "internal error" : "bad request" });
  });

  return router;
}
