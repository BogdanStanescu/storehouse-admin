# Storehouse Admin

[![CI](https://github.com/BogdanStanescu/storehouse-admin/actions/workflows/ci.yml/badge.svg)](https://github.com/BogdanStanescu/storehouse-admin/actions/workflows/ci.yml)

Storehouse Admin is the back office of Storehouse, a Next.js e-commerce platform for running one or more online stores: catalog management, orders, a revenue overview, and Stripe checkout. It also serves the REST API used by the companion storefront, [Storehouse Storefront](https://github.com/BogdanStanescu/storehouse-storefront).

**Live demo:** the admin runs at [storehouse-admin-gules.vercel.app](https://storehouse-admin-gules.vercel.app) (sign up to get your own empty store) and its storefront at [storehouse-storefront.vercel.app](https://storehouse-storefront.vercel.app). Payments use Stripe test mode: check out with the card `4242 4242 4242 4242`, any future expiry date and any CVC.

![The Storehouse Admin dashboard for a demo store called Jelly & Beans: total revenue, sales, products in stock and a monthly revenue chart](docs/dashboard.png)

<details>
<summary>Products and orders</summary>

![The products table: name, archived and featured flags, price, category, size and colour](docs/products.png)

![The orders table with a paid test order: products, phone, address, total and paid status](docs/orders.png)

</details>


## Features

- **Multiple stores per account.** Signed-in users create stores, switch between them from the navbar, rename them and delete them. A user with no store is prompted to create one; every dashboard page is scoped to a store the user owns.
- **Billboards.** A label plus a hero image uploaded to Cloudinary.
- **Categories.** Each category belongs to a store and points at a billboard.
- **Sizes and colors.** Name/value pairs. Color values are validated as hex codes.
- **Products.** Name, price, category, size, color, one or more Cloudinary images, and `featured` / `archived` flags.
- **Orders.** A read-only table of the store's orders with products, phone, address, total price and paid status.
- **Overview page.** Total revenue, number of paid orders, number of non-archived products, and a bar chart of revenue per calendar month.
- **Tables and forms.** Every list page has a searchable, paginated table. Billboards, categories, sizes, colors and products also have row actions (copy ID, edit, delete with confirmation) and create/edit forms validated with zod.
- **Built-in API reference.** Each resource page lists its endpoint URLs for the current store with copy buttons, and the settings page shows the base URL the storefront needs.
- **Public API for the storefront.** Read endpoints for billboards, categories, sizes, colors and products, plus a checkout endpoint.
- **Stripe checkout and webhook.** The checkout endpoint creates an unpaid order and a Stripe Checkout Session; the webhook marks the order as paid, stores the customer's address and phone, and archives the purchased products.

## How it works

```mermaid
flowchart LR
    admin([Store admin]) -->|signs in| clerk[Clerk]
    admin --> dash[Admin dashboard<br/>Next.js]
    clerk -.->|session| dash
    dash -->|upload widget| cloud[Cloudinary]
    dash <-->|Prisma| db[(PostgreSQL)]
    store[Storefront<br/>storehouse-storefront] -->|GET /api/storeId/...| dash
    store -->|POST /api/storeId/checkout| dash
    dash -->|create Checkout Session| stripe[Stripe]
    stripe -->|checkout.session.completed| hook["/api/webhook"]
    hook -->|order marked paid,<br/>products archived| db
```

Pages live under `app/(dashboard)/[storeId]/(routes)`. They are server components that read from PostgreSQL with Prisma and pass data to client components for tables and forms. Forms send changes to the route handlers in `app/api` with axios. The overview figures are computed in `actions/`.

Authentication uses Clerk. `middleware.ts` runs Clerk's `authMiddleware` on every route, and the dashboard layouts check that the signed-in user owns the store in the URL. The write endpoints under `/api/{storeId}` check the Clerk user and confirm the store belongs to that user before changing anything.

### Stack

| Area | Library |
| --- | --- |
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Auth | Clerk (`@clerk/nextjs` 4) |
| Database | PostgreSQL through Prisma 5 (`relationMode = "prisma"`) |
| Payments | Stripe (`stripe` 14, API version `2023-10-16`) |
| Images | Cloudinary upload widget (`next-cloudinary`), rendered with `next/image` |
| UI | Tailwind CSS, shadcn/ui, Radix UI, lucide-react, cmdk |
| Forms | react-hook-form with zod |
| Tables | TanStack Table |
| Client state | Zustand (create-store modal) |
| Charts | Recharts |
| Other | axios, date-fns, react-toastify |

### Data model

Defined in `prisma/schema.prisma`. All IDs are UUIDs, and every model has `created_at` and `updated_at`.

| Model | Key fields | Relations |
| --- | --- | --- |
| `Store` | `name`, `user_id` (Clerk user ID) | has many billboards, categories, sizes, colors, products, orders |
| `Billboard` | `label`, `image_url` | belongs to a store; has many categories |
| `Category` | `name` | belongs to a store and a billboard; has many products |
| `Size` | `name`, `value` | belongs to a store; has many products |
| `Color` | `name`, `value` (hex) | belongs to a store; has many products |
| `Product` | `name`, `price` (integer), `is_featured`, `is_archived` | belongs to a store, a category, a size and a color; has many images and order items |
| `Image` | `url` | belongs to a product (deleted with it) |
| `Order` | `is_paid`, `phone`, `address` | belongs to a store; has many order items |
| `OrderItems` | none beyond the keys | joins an order to a product |

### API routes

"Session" means the handler requires a signed-in Clerk user. "Owner" means it also checks that the store in the URL belongs to that user. Read endpoints do no auth check in the handler, but see the note on `middleware.ts` under Notes and limitations.

| Method | Route | Handler auth | Notes |
| --- | --- | --- | --- |
| POST | `/api/stores` | Session | Body: `name` |
| PATCH, DELETE | `/api/stores/{storeId}` | Session, own store only | PATCH body: `name` |
| GET | `/api/{storeId}/billboards` | None | All billboards of the store |
| POST | `/api/{storeId}/billboards` | Owner | Body: `label`, `image_url` |
| GET | `/api/{storeId}/billboards/{billboardId}` | None | |
| PATCH, DELETE | `/api/{storeId}/billboards/{billboardId}` | Owner | |
| GET | `/api/{storeId}/categories` | None | |
| POST | `/api/{storeId}/categories` | Owner | Body: `name`, `billboardId` |
| GET | `/api/{storeId}/categories/{categoryId}` | None | |
| PATCH, DELETE | `/api/{storeId}/categories/{categoryId}` | Owner | |
| GET | `/api/{storeId}/sizes` | None | |
| POST | `/api/{storeId}/sizes` | Owner | Body: `name`, `value` |
| GET | `/api/{storeId}/sizes/{sizeId}` | None | |
| PATCH, DELETE | `/api/{storeId}/sizes/{sizeId}` | Owner | |
| GET | `/api/{storeId}/colors` | None | |
| POST | `/api/{storeId}/colors` | Owner | Body: `name`, `value` |
| GET | `/api/{storeId}/colors/{colorId}` | None | |
| PATCH, DELETE | `/api/{storeId}/colors/{colorId}` | Owner | |
| GET | `/api/{storeId}/products` | None | Non-archived products, newest first, with images, category, size and color. Query filters: `categoryId`, `colorId`, `sizeId`, `isFeatured` |
| POST | `/api/{storeId}/products` | Owner | Body: `name`, `price`, `categoryId`, `sizeId`, `colorId`, `images`, `isFeatured`, `isArchived` |
| GET | `/api/{storeId}/products/{productId}` | None | Includes images, category, size and color |
| PATCH, DELETE | `/api/{storeId}/products/{productId}` | Owner | PATCH replaces the product's images |
| POST, OPTIONS | `/api/{storeId}/checkout` | None | Body: `productIds`. Returns `{ url }` for Stripe Checkout. Sends `Access-Control-Allow-Origin: *` |
| POST | `/api/webhook` | Stripe signature | Handles `checkout.session.completed` |

### Payment flow

1. The storefront sends `POST /api/{storeId}/checkout` with a list of product IDs.
2. The route loads the products and builds one Stripe line item per product, with quantity 1, in USD, at `price * 100` cents.
3. It creates an `Order` with `is_paid = false` and one `OrderItems` row per product.
4. It creates a Stripe Checkout Session in `payment` mode that collects the billing address and phone number, stores the order ID in `metadata.orderId`, and sends the customer back to `{FRONTEND_STORE_URL}/cart?success=1` or `{FRONTEND_STORE_URL}/cart?canceled=1`. The session URL is returned to the storefront.
5. When the payment completes, Stripe calls `POST /api/webhook`. The route verifies the signature with `STRIPE_WEBHOOK_SECRET`, sets the order's `is_paid`, `address` and `phone`, and sets `is_archived = true` on every product in the order so it no longer appears in the public product list.

## Key decisions

- **Stripe's webhook marks an order paid, not the browser.** The [checkout route](app/api/%5BstoreId%5D/checkout/route.ts) saves the order as unpaid and opens a Stripe Checkout Session. Only a `checkout.session.completed` event whose signature checks out in the [webhook route](app/api/webhook/route.ts) marks it paid and archives the sold products. The tradeoff is one webhook secret per environment; in return, a closed tab or a hand-made redirect can't mark an order paid.
- **Every write checks who owns the store.** `middleware.ts` only proves someone is signed in. Each write handler, for example [products](app/api/%5BstoreId%5D/products/route.ts), also loads the store by its ID and the Clerk user's ID and answers 404 when they don't match. That costs one extra query per write, and one user can't change another user's store.
- **One product validation for create and update.** [`lib/product-body.ts`](lib/product-body.ts) names the first missing field, and both product routes use it, so the two can't drift apart. It's tested on its own in [`tests/product-body.test.ts`](tests/product-body.test.ts).
- **Relations enforced by Prisma (`relationMode = "prisma"`).** The database has no foreign keys; Prisma checks relations in code. That's why deleting a store with products still attached fails instead of cascading (see [Notes and limitations](#notes-and-limitations)).
- **Tests mock Prisma, Clerk and Stripe.** CI runs with no database, account or secret, so every push is checked. The tradeoff: the tests cover each handler's logic, not real queries against PostgreSQL.

## Getting started

### Prerequisites

- Node.js 18.17 or later (required by Next.js 14) and npm
- A PostgreSQL database. The included `docker-compose.yml` starts one locally: `docker compose up -d`
- A Clerk application
- A Stripe account (test mode works) and, for local webhooks, the [Stripe CLI](https://stripe.com/docs/stripe-cli)
- A Cloudinary account with an unsigned upload preset

### Environment variables

Create a `.env` file in the project root. It is listed in `.gitignore`.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | `prisma/schema.prisma` | PostgreSQL connection string, e.g. `postgresql://storehouse:storehouse@localhost:5432/storehouse` with the included `docker-compose.yml` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `@clerk/nextjs` (`ClerkProvider` in `app/layout.tsx`, `middleware.ts`) | Clerk publishable key |
| `CLERK_SECRET_KEY` | `@clerk/nextjs` | Clerk secret key |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `@clerk/nextjs` | Optional. Set to `/sign-in` to use the app's own sign-in page instead of Clerk's hosted page |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `@clerk/nextjs` | Optional. Set to `/sign-up` for the same reason |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | `next-cloudinary` (`components/ui/image-upload.tsx`) | Cloudinary cloud name for the upload widget |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | `components/ui/image-upload.tsx` | Name of an unsigned upload preset in your Cloudinary account (Settings, Upload, Upload presets) |
| `STRIPE_API_KEY` | `lib/stripe.ts` | Stripe secret key |
| `STRIPE_WEBHOOK_SECRET` | `app/api/webhook/route.ts` | Signing secret for verifying webhook events |
| `FRONTEND_STORE_URL` | `app/api/[storeId]/checkout/route.ts` | Base URL of the storefront, used for the Stripe success and cancel redirects |

The Clerk and Cloudinary variables are not referenced in this repository's code. The libraries read them directly.

The Cloudinary upload preset is set in code, not through an environment variable: `uploadPreset="fiq44sze"` in `components/ui/image-upload.tsx`. Replace it with the name of an unsigned preset in your own Cloudinary account.

### Install and run

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

`prisma generate` builds the Prisma client and `prisma db push` creates the tables in the database from `DATABASE_URL`. The repository has no migrations folder, so the schema is applied with `db push`. Neither step runs automatically, since `package.json` has no `postinstall` script.

The dashboard runs at http://localhost:3000. After signing in you are asked to create your first store.

Other scripts: `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`, `npm test`.

### Stripe webhooks in development

The order is marked as paid only when the webhook receives `checkout.session.completed`. To forward events to your local server:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/webhook
```

`stripe listen` prints a signing secret that starts with `whsec_`. Put it in `STRIPE_WEBHOOK_SECRET` and restart the dev server.

### Connecting the storefront

The storefront needs the API base URL of a store, `http://localhost:3000/api/{storeId}`. The settings page shows it under the label `NEXT_PUBLIC_API_URL`. Set `FRONTEND_STORE_URL` in this project to the storefront's URL so Stripe redirects customers back to it.

## Tests and CI

```bash
npm test
```

31 tests in 5 files, run by Vitest in Node. They live in [`tests/`](tests) and need no database, Clerk or Stripe account: Prisma, Clerk's `auth()`, the Stripe client and `next/headers` are replaced with mocks.

| Suite | What it checks |
| --- | --- |
| [`tests/api/products.test.ts`](tests/api/products.test.ts) | Creating a product: 401 when signed out, 400 naming the first missing field, 404 for a store the user does not own, and the stored data (whole-number price, image URLs only). Listing: only products for sale, newest first, filtered by category, colour, size and the featured flag |
| [`tests/api/checkout.test.ts`](tests/api/checkout.test.ts) | An empty cart is refused; only this store's products that are not archived can be bought; the unpaid order holds the products that were found; the Stripe Checkout session is priced in cents, returns to the storefront and carries the order ID; CORS headers on every answer |
| [`tests/api/webhook.test.ts`](tests/api/webhook.test.ts) | The raw body is verified against the Stripe signature and webhook secret; a bad signature is refused with 400; a completed checkout marks the order paid with the address and phone and archives the sold products; other events are ignored |
| [`tests/actions.test.ts`](tests/actions.test.ts) | Dashboard figures: revenue from paid orders only, revenue per month with all twelve months, paid orders as sales, products not archived as stock |
| [`tests/product-body.test.ts`](tests/product-body.test.ts) | The product validation shared by the create and update routes in [`lib/product-body.ts`](lib/product-body.ts) |

**CI.** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push to `main` and on pull requests: `npm ci`, `npm run lint`, `npm run typecheck` and `npm test` on Node 22. It uses no secrets.

## Notes and limitations

- **CORS headers** are set only on the checkout route.
- **Prices are whole numbers.** `Product.price` is an integer, the currency is fixed to USD in the checkout route and in the dashboard's formatter, and every product is sold with quantity 1.
- **Revenue chart groups by month only.** Orders are bucketed by calendar month without the year, so orders from the same month of different years are added together. Revenue figures are the sum of product prices in paid orders.
- **Deleting a store** fails while it still has related records. Only `Image` has a cascading delete; the settings page asks the user to remove products and categories first.
