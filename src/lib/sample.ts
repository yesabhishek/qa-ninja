import type { Area, Citation, Finding, Method, Priority, Result, Review, TestCase } from './types';

/* A made-up shop, so people can look around before adding a key. */

type Row = [title: string, method: Method, priority: Priority, result: Result, steps: string[], expected: string, why: string, source: Snippet | null, finding?: Finding];
type Snippet = [path: string, line: number, code: string, note: string, height?: number, before?: number];

const data: [name: string, purpose: string, paths: string[], rows: Row[]][] = [
  ['Checkout', 'Takes payment and creates the order.', ['src/app/api/checkout/route.ts', 'src/app/checkout/page.tsx', 'src/lib/stripe.ts', 'src/lib/discounts.ts'], [
    ['A retried payment charges the card once', 'functional', 'essential', 'failed', ['Add an item and go to checkout', 'Send the same payment request twice within two seconds'], 'One charge in Stripe and one order.', 'The payment is created without a key that ties repeats together.', ["src/app/api/checkout/route.ts", 46, "const { amount, currency } = priceOf(cart);\nconst order = await createOrder(cart, session.user.id);\nawait stripe.paymentIntents.create({ amount, currency });\nreturn Response.json({ orderId: order.id });", "Creates the payment without anything that ties a repeat to the first try", 1, 2], { severity: 'blocker', title: 'A retried payment can charge the customer twice', what: 'If the connection drops and the browser retries, Stripe sees two separate payments. The customer pays twice.', reproduce: 'Send the same checkout request twice within two seconds. Two charges appear in Stripe.', fix: 'Give Stripe a key tied to the order, so a repeat is recognised.', path: 'src/app/api/checkout/route.ts', line: 48, before: 'await stripe.paymentIntents.create({ amount, currency });', after: 'await stripe.paymentIntents.create(\n  { amount, currency },\n  { idempotencyKey: order.id },\n);' }],
    ['Checkout explains what to do when Stripe times out', 'errors', 'important', 'failed', ['Block requests to Stripe', 'Press Pay'], 'A message says the card wasn’t charged and offers another try.', 'The payment call has no error handling, so the page fails to render.', ["src/app/checkout/page.tsx", 110, "async function submit() {\n  setBusy(true);\n  const res = await pay(cart);\n  router.push(`/orders/${res.orderId}`);\n}", "A failed call throws here and nothing catches it", 1, 2], { severity: 'high', title: 'Checkout goes blank when Stripe times out', what: 'The customer can’t tell whether they paid.', reproduce: 'Block requests to Stripe in the browser and press Pay.', fix: 'Show a message and a way to try again.', path: 'src/app/checkout/page.tsx', line: 112, before: 'const res = await pay(cart);', after: 'const res = await pay(cart).catch(() => ({ error: "timeout" }));\nif (res.error) return setNotice("We couldn’t reach the bank. You haven’t been charged. Try again.");' }],
    ['Discount codes can’t be stacked', 'functional', 'important', 'passed', ['Apply one code', 'Apply a second code'], 'The second code replaces the first.', 'applyDiscount in src/lib/discounts.ts stores a single code on the cart.', ["src/lib/discounts.ts", 12, "export const applyDiscount = (cart: Cart, code: string) => ({ ...cart, discount: code });", "A new code replaces the old one"]],
    ['Every field can be reached by keyboard', 'accessibility', 'important', 'passed', ['Open checkout', 'Move through the form with Tab'], 'Focus visits each field in order and stays visible.', 'The form uses native inputs with labels and no custom tab order.', ["src/app/checkout/page.tsx", 58, "<label htmlFor=\"card\">Card number</label>\n<input id=\"card\" name=\"card\" inputMode=\"numeric\" required />", "A native input with its own label", 2]],
    ['Apple Pay completes on a real iPhone', 'functional', 'extra', 'unsure', ['Open checkout on an iPhone with a test card', 'Pay with Apple Pay'], 'The order confirmation appears.', 'This depends on the Stripe dashboard and the device, so a person has to run it.', null],
  ]],
  ['Orders API', 'Lets customers and staff look up orders.', ['src/app/api/orders/route.ts', 'src/app/api/orders/[id]/route.ts', 'prisma/schema.prisma'], [
    ['An order opens only for the person who placed it', 'security', 'essential', 'failed', ['Sign in as one customer', 'Open an order number that belongs to another'], 'The page says the order can’t be found.', 'The lookup uses the order number alone.', ["src/app/api/orders/[id]/route.ts", 16, "const session = await requireUser();\nconst order = await db.order.findUnique({\n  include: { lines: true },\n  where: { id: params.id }\n});", "Looks the order up by its number, without its owner", 1, 3], { severity: 'blocker', title: 'Any signed-in customer can open someone else’s order', what: 'The page checks that you’re signed in, but not that the order is yours. Names and addresses are exposed.', reproduce: 'Sign in as one customer and open an order number that belongs to another.', fix: 'Look the order up by its number and its owner together.', path: 'src/app/api/orders/[id]/route.ts', line: 19, before: 'where: { id: params.id }', after: 'where: { id: params.id, userId: session.user.id }' }],
    ['Totals match the sum of the order lines', 'data', 'essential', 'passed', ['Place an order with several items and a discount', 'Compare the total with its lines'], 'The total equals the lines minus the discount.', 'The total is computed from the saved lines inside one transaction.', ["src/app/api/orders/route.ts", 41, "const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0) - discount;", "The total is the lines minus the discount"]],
    ['Unknown order numbers return not found', 'errors', 'important', 'passed', ['Open an order number that doesn’t exist'], 'A clear not found answer, without server details.', 'The route returns 404 when the lookup is empty.', ["src/app/api/orders/[id]/route.ts", 21, "if (!order) return Response.json({ error: 'Order not found' }, { status: 404 });", "An empty lookup answers not found"]],
    ['The order list stays fast with 10,000 orders', 'performance', 'important', 'passed', ['Fill the database with 10,000 orders', 'Open the order list'], 'The first page loads within a second.', 'Results are paged and userId is indexed in the schema.', ["prisma/schema.prisma", 48, "@@index([userId, createdAt])", "The list query is covered by this index"]],
  ]],
  ['Accounts', 'Sign-up, sign-in and password reset.', ['src/lib/auth/session.ts', 'src/lib/auth/reset.ts', 'src/app/(auth)/sign-in/page.tsx'], [
    ['A reset link stops working after 30 minutes', 'security', 'important', 'failed', ['Request a password reset', 'Wait an hour, then use the link'], 'The link is refused and a new one is offered.', 'The token’s expiry time is saved but never compared.', ["src/lib/auth/reset.ts", 31, "export async function useToken(value: string) {\n  const token = await db.resetToken.findUnique({ where: { value } });\n  if (!token) return invalid();\n  return signIn(token.userId);\n}", "Any token that exists is accepted, however old it is", 1, 2], { severity: 'high', title: 'Password reset links never expire', what: 'An old email is enough to take over an account.', reproduce: 'Request a reset, wait a day, then use the link.', fix: 'Reject links that are past their expiry time.', path: 'src/lib/auth/reset.ts', line: 33, before: 'if (!token) return invalid();', after: 'if (!token || token.expiresAt < new Date()) return invalid();' }],
    ['Sign-in slows down after repeated wrong passwords', 'security', 'essential', 'passed', ['Enter a wrong password ten times'], 'Further tries are delayed.', 'The sign-in action calls the shared rate limiter before checking the password.', ["src/lib/auth/session.ts", 24, "await limitSignIn(email);\nconst user = await checkPassword(email, password);", "The limiter runs before the password check", 2]],
    ['Passwords are stored hashed', 'security', 'essential', 'passed', ['Create an account', 'Look at its row in the database'], 'Only a hash is stored.', 'createUser hashes with argon2 before saving.', ["src/lib/auth/session.ts", 61, "data: { email, passwordHash: await argon2.hash(password) }", "Only the hash is saved"]],
    ['Changing email asks for the password again', 'functional', 'important', 'passed', ['Open account settings', 'Change the email address'], 'The current password is required.', 'The update action verifies the password first.', ["src/lib/auth/session.ts", 83, "if (!(await checkPassword(user.email, currentPassword))) return wrongPassword();", "Refuses the change without the current password"]],
  ]],
  ['Catalogue', 'Browsing and searching products.', ['src/app/products/page.tsx', 'src/lib/search.ts'], [
    ['Search handles an empty query', 'functional', 'important', 'passed', ['Search with nothing typed'], 'All products are listed.', 'An empty query skips the filter in src/lib/search.ts.', ["src/lib/search.ts", 9, "if (!query.trim()) return db.product.findMany({ take: PAGE });", "An empty search returns every product, a page at a time"]],
    ['Sold-out items can’t be added to the cart', 'data', 'essential', 'passed', ['Open a product with no stock', 'Try to add it'], 'The button is off and the server refuses too.', 'Stock is checked in the add action as well as the page.', ["src/app/products/page.tsx", 74, "if (product.stock < 1) return { error: 'Sold out' };", "The server refuses an item with no stock"]],
    ['Product photos have useful descriptions', 'accessibility', 'extra', 'failed', ['Open the product list with a screen reader'], 'Each photo is described by its product name.', 'Images are rendered with an empty description.', ["src/app/products/page.tsx", 39, "{products.map((p) => (\n  <li key={p.id}>\n    <Image src={p.photo} alt=\"\" />\n    <h3>{p.name}</h3>\n  </li>\n))}", "The photo has an empty description", 1, 2], { severity: 'minor', title: 'Screen readers skip product photos', what: 'People using a screen reader aren’t told which product a photo shows.', reproduce: 'Open the product list with VoiceOver and move through the photos.', fix: 'Use the product name as the image description.', path: 'src/app/products/page.tsx', line: 41, before: '<Image src={p.photo} alt="" />', after: '<Image src={p.photo} alt={p.name} />' }],
  ]],
  ['Admin', 'Staff tools for products and exports.', ['src/app/admin/products/actions.ts', 'src/app/admin/export/route.ts'], [
    ['Deleting a product can be undone', 'data', 'important', 'failed', ['Open Products in Admin', 'Delete a product'], 'The product is hidden and can be restored.', 'The row is removed from the database straight away.', ["src/app/admin/products/actions.ts", 25, "export async function remove(id: string) {\n  await requireStaff();\n  await db.product.delete({ where: { id } });\n  revalidatePath('/admin/products');\n}", "Deletes the row for good", 1, 2], { severity: 'high', title: 'Deleting a product is instant and permanent', what: 'One wrong click removes a live product with no way back.', reproduce: 'Click Delete on any product in Admin.', fix: 'Archive it, so it can be restored.', path: 'src/app/admin/products/actions.ts', line: 27, before: 'await db.product.delete({ where: { id } });', after: 'await db.product.update({ where: { id }, data: { archivedAt: new Date() } });' }],
    ['Staff can’t change their own role', 'security', 'essential', 'passed', ['Sign in as staff', 'Try to become an owner'], 'The change is refused.', 'Role changes require the owner role on the server.', ["src/app/admin/products/actions.ts", 52, "if (session.user.role !== 'owner') return forbidden();", "Only an owner gets past this line"]],
    ['Large exports don’t slow the shop', 'performance', 'extra', 'unsure', ['Export 50,000 orders while browsing the shop'], 'The shop stays responsive.', 'The effect depends on the server’s size, so it has to be measured.', null],
  ]],
];

const citation = ([path, from, code, note, height = 1, before = 0]: Snippet): Citation => ({ path, start: from + before, end: from + before + height - 1, note, from, code });

const areas: Area[] = data.map(([name, purpose, paths], i) => ({ id: `a${i + 1}`, name, purpose, paths, state: 'checked' }));
const cases: TestCase[] = data.flatMap(([, , , rows], i) =>
  rows.map(([title, method, priority, result, steps, expected, why, source, finding], n) => ({ id: `a${i + 1}-c${n + 1}`, areaId: `a${i + 1}`, title, method, priority, steps, expected, result, why, finding: finding ?? null, citations: source ? [citation(source)] : [], manual: null })),
);

export const SAMPLE: Review = {
  id: 'sample',
  name: 'Fernway storefront',
  source: { kind: 'sample', label: 'Sample project', ref: null, commit: null },
  createdAt: '2026-12-31T09:00:00.000Z',
  finishedAt: '2026-12-31T09:06:00.000Z',
  status: 'done',
  error: null,
  model: 'none',
  files: { read: areas.reduce((n, a) => n + a.paths.length, 0), skipped: [{ path: '.env', reason: 'May hold secrets' }] },
  project: {
    summary: 'An online shop for house plants, with customer accounts and an admin area for staff.',
    stack: ['TypeScript', 'Next.js', 'PostgreSQL', 'Prisma', 'Stripe'],
    entities: [
      { name: 'User', description: 'A customer or staff member, with a role.' },
      { name: 'Product', description: 'Something for sale, with price, stock and photo.' },
      { name: 'Order', description: 'Belongs to one user and has many order lines.' },
      { name: 'OrderLine', description: 'One product in an order, with the price at the time.' },
      { name: 'ResetToken', description: 'A password reset request for one user, with an expiry time.' },
    ],
  },
  areas,
  cases,
  usage: { input: 0, cached: 0, output: 0 },
};
