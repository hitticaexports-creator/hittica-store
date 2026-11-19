/* Client-safe payment configuration (public env only). */

export const STRIPE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";
export const PAYPAL_CLIENT_ID = process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ?? "";
/** `NEXT_PUBLIC_DEMO_CHECKOUT=true` — complete orders locally without a payment provider. */
export const DEMO_CHECKOUT = process.env.NEXT_PUBLIC_DEMO_CHECKOUT === "true";

export const paymentOptions = {
  stripe: STRIPE_PUBLISHABLE_KEY.length > 0,
  paypal: PAYPAL_CLIENT_ID.length > 0,
  demo: DEMO_CHECKOUT,
};
