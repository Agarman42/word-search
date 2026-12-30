import { failClosedEmailSender } from './email.ts';
import { DEPLOYED_ALLOWED_ORIGINS, handlePlusRequest, type PlusRuntime } from './handler.ts';
import { SqlPlusStore, type SqlDatabase } from './store.ts';

export interface Env {
  DB: SqlDatabase;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  ENTITLEMENT_SIGNING_KEY?: string;
  EMAIL_PEPPER?: string;
  PUBLIC_APP_URL?: string;
  ALLOWED_ORIGINS?: string;
}

export default {
  async fetch(request: Request, env: Env, ctx?: { waitUntil(task: Promise<unknown>): void }): Promise<Response> {
    const runtime: PlusRuntime = {
      store: new SqlPlusStore(env.DB),
      stripeSecretKey: env.STRIPE_SECRET_KEY,
      stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET ?? '',
      entitlementSigningKey: env.ENTITLEMENT_SIGNING_KEY ?? '',
      emailPepper: env.EMAIL_PEPPER ?? '',
      emailSender: failClosedEmailSender,
      allowLocalCheckout: false,
      deployed: true,
      publicAppUrl: env.PUBLIC_APP_URL ?? 'https://agarman42.github.io/word-search/',
      allowedOrigins: env.ALLOWED_ORIGINS
        ? env.ALLOWED_ORIGINS.split(',').map((value) => value.trim()).filter(Boolean)
        : DEPLOYED_ALLOWED_ORIGINS,
      waitUntil: ctx ? (task) => ctx.waitUntil(task) : undefined,
    };
    return handlePlusRequest(request, runtime);
  },
};
