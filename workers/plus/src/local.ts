import { handlePlusRequest, LOCAL_ALLOWED_ORIGINS, type PlusRuntime } from './handler.ts';
import type { EmailSender } from './email.ts';
import type { PlusStore } from './store.ts';
import { randomToken } from './crypto.ts';

export function createLocalMailboxSender(store: PlusStore): EmailSender {
  return {
    configured: true,
    async sendRestoreLink(_email, restoreUrl) {
      await store.saveMailboxEntry({
        id: randomToken(8),
        restoreUrl,
        createdAt: Date.now(),
      });
    },
    async discardRestoreLink() {
      /* same async shape as a real send, without writing a mailbox row */
    },
  };
}

export async function handleLocalPlusRequest(request: Request, runtime: PlusRuntime): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === 'GET' && url.pathname === '/local/mailbox') {
    const entries = await runtime.store.listMailbox();
    return new Response(JSON.stringify({ entries: entries.map((entry) => ({ restoreUrl: entry.restoreUrl })) }), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
  return handlePlusRequest(request, {
    ...runtime,
    allowLocalCheckout: true,
    deployed: false,
    allowedOrigins: runtime.allowedOrigins ?? LOCAL_ALLOWED_ORIGINS,
  });
}
