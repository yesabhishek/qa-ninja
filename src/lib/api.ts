import 'server-only';
import { UserError } from './types';

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** Whether the page was opened on this computer, and not on a website someone put it on. */
export const isLocal = (host: string | null) => LOCAL.test(host ?? '');

/** QA Ninja has no accounts, so it only answers pages on this machine. This stops other websites from reaching it through the browser. */
function guard(req: Request) {
  const host = req.headers.get('host') ?? '';
  if (!isLocal(host)) throw new UserError('QA Ninja only answers on localhost.', 403);
  const origin = req.headers.get('origin');
  if (origin && origin !== `http://${host}`) throw new UserError('That request came from another site.', 403);
}

export function handler<C>(fn: (req: Request, ctx: C) => Promise<unknown>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      guard(req);
      const out = await fn(req, ctx);
      return out instanceof Response ? out : Response.json(out ?? { ok: true });
    } catch (error) {
      if (error instanceof UserError) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      return Response.json({ error: 'Something in QA Ninja failed. The terminal has the details.' }, { status: 500 });
    }
  };
}
