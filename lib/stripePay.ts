// SERVER ONLY. Takes the deposit on a Stripe Checkout page. Stripe uses one permanent key,
// so unlike QuickBooks there is no login that can lapse. Plain web calls, no extra package.
const clean = (v?: string) => v?.trim().replace(/^["']+|["']+$/g, "").trim();

export const isStripeId = (id: string | null | undefined) => !!id && id.startsWith("cs_");
export const stripeKey = () => clean(process.env.STRIPE_SECRET_KEY);
export const stripeConfigured = () => !!stripeKey();

async function call(path: string, form?: URLSearchParams, extraHeaders?: Record<string, string>): Promise<Record<string, unknown>> {
  const key = stripeKey();
  if (!key) throw new Error("Stripe is not set up (STRIPE_SECRET_KEY is missing)");
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, ...extraHeaders, ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: form?.toString(),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown> & { error?: { message?: string; code?: string } };
  if (!res.ok) {
    const why = [body.error?.code, body.error?.message].filter(Boolean).join(": ").slice(0, 200);
    console.error(`Stripe error ${res.status} ${path.split("/")[0]} ${why}`);
    throw new Error(`Stripe error ${res.status}${why ? ` - ${why}` : ""}`);
  }
  return body;
}

export function checkoutForm(o: {
  cents: number; description: string; email?: string; requestId?: string; successUrl: string; cancelUrl: string;
}): URLSearchParams {
  const f = new URLSearchParams({
    mode: "payment",
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][unit_amount]": String(Math.round(o.cents)),
    "line_items[0][price_data][product_data][name]": o.description,
    "line_items[0][quantity]": "1",
    success_url: o.successUrl,
    cancel_url: o.cancelUrl,
    billing_address_collection: "required",
  });
  if (o.email) f.set("customer_email", o.email);
  if (o.requestId) {
    f.set("client_reference_id", o.requestId);
    f.set("metadata[request_id]", o.requestId);
  }
  return f;
}

export async function createCheckout(o: Parameters<typeof checkoutForm>[0]): Promise<{ id: string; url: string }> {
  const b = await call("checkout/sessions", checkoutForm(o));
  if (typeof b.id !== "string" || typeof b.url !== "string") throw new Error("Stripe gave no payment link");
  return { id: b.id, url: b.url };
}

export async function getCheckout(id: string): Promise<{ paid: boolean; expired: boolean; url: string | null; cents: number }> {
  const b = await call(`checkout/sessions/${encodeURIComponent(id)}`);
  return {
    paid: b.payment_status === "paid",
    expired: b.status === "expired",
    url: typeof b.url === "string" ? b.url : null,
    cents: typeof b.amount_total === "number" ? b.amount_total : 0,
  };
}

export async function checkoutPaid(id: string): Promise<{ paid: boolean; expired: boolean }> {
  const { paid, expired } = await getCheckout(id);
  return { paid, expired };
}

// Closes an unpaid checkout so it cannot be paid later. Quietly fine if already closed.
export async function expireCheckout(id: string): Promise<void> {
  await call(`checkout/sessions/${encodeURIComponent(id)}/expire`, new URLSearchParams()).catch(() => undefined);
}

// A quick look that the key still works. Never throws.
export async function stripeHealth(): Promise<boolean> {
  try {
    await call("checkout/sessions?limit=1");
    return true;
  } catch {
    return false;
  }
}

// Proves a client could pay: opens a $1 checkout and closes it again.
export async function testStripe(): Promise<void> {
  const made = await createCheckout({
    cents: 100, description: "Test, please ignore",
    successUrl: "https://book.coastalairassessments.com/", cancelUrl: "https://book.coastalairassessments.com/",
  });
  await expireCheckout(made.id);
}

// Refunds part or all of a card payment made through Checkout. The idempotency key is the job, so pressing
// the button twice, or a retry after a slow answer, can never refund the same job twice.
export async function refundCheckout(sessionId: string, cents: number, idempotencyKey: string): Promise<{ id: string }> {
  const session = await call(`checkout/sessions/${encodeURIComponent(sessionId)}`);
  const intent = typeof session.payment_intent === "string" ? session.payment_intent : null;
  if (!intent || session.payment_status !== "paid") throw new Error("That payment was not found as paid in Stripe");
  // Already refunded (for instance a refund Stripe finished after an approval)? Then that is the answer: never refund twice.
  const existing = await call(`refunds?payment_intent=${encodeURIComponent(intent)}&limit=20`);
  const list = Array.isArray(existing.data) ? (existing.data as { id?: string; amount?: number; status?: string }[]) : [];
  const done = list.find((x) => x.amount === Math.round(cents) && x.status !== "failed" && x.status !== "canceled");
  if (done && typeof done.id === "string") return { id: done.id };
  // Stripe replays an old failed answer for a reused key, so the key changes each minute; the check above stops a double refund.
  const b = await call("refunds", new URLSearchParams({ payment_intent: intent, amount: String(Math.round(cents)) }), { "Idempotency-Key": `${idempotencyKey}-${Math.floor(Date.now() / 60000)}` });
  if (typeof b.id !== "string") throw new Error("Stripe gave no refund id");
  return { id: b.id };
}
