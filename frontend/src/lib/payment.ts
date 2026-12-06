/** sessionStorage key: last online-payment order, so /checkout/result can retry payment. */
export const LAST_ONLINE_ORDER_KEY = "niyenin:last-online-order";

export type LastOnlineOrder = { order_number: string; email: string };

export function readLastOnlineOrder(): LastOnlineOrder | null {
  try {
    const raw = sessionStorage.getItem(LAST_ONLINE_ORDER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastOnlineOrder>;
    return parsed.order_number && parsed.email
      ? { order_number: parsed.order_number, email: parsed.email }
      : null;
  } catch {
    return null;
  }
}

/** Only follow a payment link that points at SSLCOMMERZ over HTTPS. */
export function isTrustedGatewayUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      (url.hostname === "sslcommerz.com" || url.hostname.endsWith(".sslcommerz.com"))
    );
  } catch {
    return false;
  }
}

export function saveLastOnlineOrder(value: LastOnlineOrder) {
  try {
    sessionStorage.setItem(LAST_ONLINE_ORDER_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable — result page asks for the email instead */
  }
}
