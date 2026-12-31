import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';

/*
 * Stands in for the model service, so the whole pipeline can be tested without a key.
 * It answers like Claude, or like GPT when asked at /responses.
 * On its own: node tests/mock-model.ts 4010, then start QA Ninja with ANTHROPIC_BASE_URL=http://127.0.0.1:4010
 */

type Answer = object | { stop: string } | { status: number; code?: string; message?: string } | { broken: true } | { failed: string } | { refuse: true };
export type Script = (task: string, shared: string, count: number) => Answer;

const finding = (path: string, before: string, over = {}) => ({ severity: 'blocker', title: 'Any signed-in customer can open someone else’s order', what: 'The order is looked up by number alone.', reproduce: 'Open an order number that belongs to another customer.', fix: 'Look it up by number and owner.', path, line: 999, before, after: 'where: { id, userId }', ...over });
const cite = (path: string, line: number, quote: string) => ({ path, line, quote, note: 'These lines show it.' });

export const story: Script = (task, shared) => {
  if (task.startsWith('Describe this project'))
    return {
      name: 'Shop', summary: 'A small shop with orders and accounts.', stack: ['TypeScript', 'PostgreSQL'],
      entities: [{ name: 'Order', description: 'Belongs to one user.' }, { name: 'User', description: 'A customer.' }],
      areas: [{ name: 'Orders', purpose: 'Looks up orders.', paths: ['src/orders'] }, { name: 'Accounts', purpose: 'Sign-in.', paths: ['src/auth.ts'] }],
    };
  const orders = shared.includes('<area name="Orders">');
  const test = (key: string, title: string, method: string, priority: string) => ({ key, title, method, priority, steps: ['Do this', 'Then this'], expected: 'It holds.' });
  if (task.startsWith('Write the test plan'))
    return {
      cases: orders
        ? [test('c1', 'An order opens only for its owner', 'security', 'essential'), test('c2', 'Totals add up', 'data', 'essential'), test('c3', 'Missing orders say so', 'errors', 'important')]
        : [test('c1', 'Passwords are hashed', 'security', 'essential'), test('c2', 'Sign-in works by keyboard', 'accessibility', 'extra')],
      results: [],
    };
  return {
    cases: [],
    results: orders
      ? [
          { key: 'c1', result: 'failed', why: 'No owner check.', citations: [cite('src/orders/get.ts', 900, 'where: { id },'), cite('src/orders/get.ts', 1, 'not in the file')], finding: finding('src/orders/get.ts', 'where: { id }') },
          { key: 'c2', result: 'passed', why: 'Totals come from the lines.', citations: [cite('src/orders/get.ts', 1, '1| export const get = (id) =>\n2|   db.order.findFirst({')], finding: null },
          { key: 'c3', result: 'failed', why: 'Looks unhandled.', citations: [cite('src/made-up.ts', 1, 'export const x')], finding: finding('src/made-up.ts', 'x') },
        ]
      : [{ key: 'c1', result: 'passed', why: 'hash() is called.', citations: [cite('src/auth.ts', 1, 'hash(p)')], finding: null }],
  };
};

function likeClaude(send: Send, model: string, answer: any) {
  send('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 500 } } });
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
  send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: answer.stop ? '{"half' : JSON.stringify(answer) } });
  if (answer.broken) return send('error', { error: { type: 'overloaded_error', message: 'busy' } });
  send('content_block_stop', { index: 0 });
  send('message_delta', { delta: { stop_reason: answer.stop ?? 'end_turn', stop_sequence: null }, usage: { output_tokens: 200 } });
  send('message_stop', {});
}

/** The same amounts as above, counted OpenAI's way: cached tokens are part of the input. */
function likeGpt(send: Send, model: string, answer: any) {
  const usage = { input_tokens: 1500, input_tokens_details: { cached_tokens: 500, cache_write_tokens: 0 }, output_tokens: 200, output_tokens_details: { reasoning_tokens: 50 }, total_tokens: 1700 };
  // Microsoft's deployments can have any name. The answer carries the real one.
  const base = { id: 'resp_1', object: 'response', created_at: 1, model: model === 'my-deployment' ? 'gpt-6.2-sol-2026-11-17' : model, status: 'in_progress', output: [] as object[], error: null as object | null, incomplete_details: null as object | null, usage: null as object | null };
  const part = answer.refuse ? { type: 'refusal', refusal: 'No.' } : { type: 'output_text', text: answer.stop ? '{"half' : JSON.stringify(answer), annotations: [] };
  const item = { id: 'item_1', type: 'message', role: 'assistant', status: 'completed', content: [part] };
  const where = { item_id: 'item_1', output_index: 0, content_index: 0 };
  send('response.created', { response: base });
  if (answer.failed) return send('response.failed', { response: { ...base, status: 'failed', error: { code: answer.failed, message: 'It failed' }, usage } });
  send('response.output_item.added', { output_index: 0, item: { ...item, status: 'in_progress', content: [] } });
  send('response.content_part.added', { ...where, part: answer.refuse ? { type: 'refusal', refusal: '' } : { type: 'output_text', text: '', annotations: [] } });
  if (!answer.refuse) send('response.output_text.delta', { ...where, delta: (part as { text: string }).text });
  if (answer.broken) return send('error', { code: 'server_error', message: 'busy', param: null });
  send('response.content_part.done', { ...where, part });
  send('response.output_item.done', { output_index: 0, item });
  if (answer.stop) send('response.incomplete', { response: { ...base, status: 'incomplete', incomplete_details: { reason: answer.stop }, output: [item], usage } });
  else send('response.completed', { response: { ...base, status: 'completed', output: [item], usage } });
}

type Seen = { model: string; body: any; url: string; headers: IncomingHttpHeaders };
type Send = (type: string, data: object) => void;

export function mockModel(script: Script = story, delay = 0): Server & { seen: Seen[] } {
  const seen: Seen[] = [];
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const part of req) raw += part;
    const body = JSON.parse(raw);
    seen.push({ model: body.model, body, url: req.url!, headers: req.headers });
    const gpt = req.url!.endsWith('/responses');
    const [shared, task] = (gpt ? body.input[1] : body.messages[0]).content.map((c: { text: string }) => c.text);
    const answer = script(task, shared, seen.length) as any;
    if (delay) await new Promise((r) => setTimeout(r, delay));
    if (answer.status) {
      res.writeHead(answer.status, { 'content-type': 'application/json', 'x-should-retry': 'false' });
      return res.end(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: answer.message ?? 'no', code: answer.code } }));
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    let n = 0;
    const send: Send = (type, data) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...(gpt ? { sequence_number: n++ } : {}), ...data })}\n\n`);
    (gpt ? likeGpt : likeClaude)(send, body.model, answer);
    res.end();
  });
  return Object.assign(server, { seen });
}

if (process.argv[1]?.endsWith('mock-model.ts')) mockModel(story, Number(process.argv[3] ?? 1500)).listen(Number(process.argv[2] ?? 4010), '127.0.0.1');
