<div align="center">

<img src="app/icon.svg" alt="" width="64" height="64">

# Storehouse Admin

The back office, REST API and Stripe checkout behind the Storehouse storefront.

[![CI](https://github.com/BogdanStanescu/storehouse-admin/actions/workflows/ci.yml/badge.svg)](https://github.com/BogdanStanescu/storehouse-admin/actions/workflows/ci.yml)

[Live admin](https://storehouse-admin-gules.vercel.app) · [Live storefront](https://storehouse-storefront.vercel.app) · [Key decisions](#key-decisions) · [Getting started](#getting-started)

Case study: [bogdanstanescu.com/projects/storehouse](https://bogdanstanescu.com/projects/storehouse) · Crafted with ❤️ by [Bogdan Stanescu](https://bogdanstanescu.com)

</div>

Storehouse Admin is the back office of Storehouse, a Next.js e-commerce platform. Store owners sign up, run one or more stores, manage the catalog and follow orders and revenue. The same app serves the REST API and the Stripe checkout behind the companion [Storehouse Storefront](https://github.com/BogdanStanescu/storehouse-storefront), which has no database of its own.

**Live demo:** the admin runs at [storehouse-admin-gules.vercel.app](https://storehouse-admin-gules.vercel.app) (sign up to get your own empty store) and its storefront at [storehouse-storefront.vercel.app](https://storehouse-storefront.vercel.app). Payments use Stripe test mode: check out with the card `4242 4242 4242 4242`, any future expiry date and any CVC.

![The Storehouse Admin overview for a demo store called Jelly & Beans: total revenue, sales, products in stock and a monthly revenue chart](docs/dashboard.png)

<details>
<summary>Products and orders</summary>

![The products table: name, archived and featured flags, price, category, size and colour](docs/products.png)

![The orders table with a paid test order: products, phone, address, total and paid status](docs/orders.png)

</details>

## Key decisions

- **Only Stripe can mark an order paid.** The [checkout route](app/api/%5BstoreId%5D/checkout/route.ts) saves the order as unpaid. Only a `checkout.session.completed` event with a valid signature in the [webhook route](app/api/webhook/route.ts) marks it paid and archives the sold products, so a closed tab or a hand-made redirect changes nothing. The tradeoff is one webhook secret per environment.
- **The server sets the price.** The storefront sends product IDs only. Checkout loads them from the database, drops any that are archived or belong to another store, and prices the Stripe session itself.
- **Every write checks who owns the store.** `middleware.ts` makes the catalog paths public so the storefront can read them, which lets writes on those paths through as well. So each write handler, for example [products](app/api/%5BstoreId%5D/products/route.ts), checks the Clerk user itself, loads the store by its ID and the user's ID, and answers 404 when they don't match. One user can't change another user's store, at the cost of one extra query per write.
- **One product validation for create and update.** Both product routes use [`lib/product-body.ts`](lib/product-body.ts), which names the first missing field, so the two can't drift apart. [`tests/product-body.test.ts`](tests/product-body.test.ts) tests it on its own.
- **Relations enforced by Prisma (`relationMode = "prisma"`).** The database has no foreign keys and Prisma checks relations in code. That's why deleting a store with products still attached fails instead of cascading (see [Notes and limitations](#notes-and-limitations)).
- **Tests mock Prisma, Clerk and Stripe.** CI runs with no database, account or secret, so every push is checked. In exchange, the tests cover each handler's logic and real PostgreSQL queries go untested.

## Features

- **Multiple stores per account.** Switch stores from the navbar and rename or delete them in settings. Every dashboard page is scoped to a store the user owns.
- **Catalog.** Billboards (a label and a hero image), categories that point at a billboard, sizes, colors (values start with `#`) and products with a price, category, size, color, Cloudinary images and `featured` / `archived` flags.
- **Orders.** A read-only table with products, phone, address, total and paid status.
- **Overview.** Total revenue, paid orders, products in stock and a bar chart of revenue per calendar month.
- **Tables and forms.** Searchable, paginated tables on every list page, row actions (copy ID, edit, delete with confirmation) and forms validated with zod.
- **Built-in API reference.** Each resource page lists its endpoint URLs with copy buttons, and the settings page shows the base URL the storefront needs.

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

Pages live under `app/(dashboard)/[storeId]/(routes)`. They are server components that read from PostgreSQL with Prisma and pass the data to client components for tables and forms. Forms send changes to the route handlers in `app/api` with axios. The overview figures are computed in `actions/`.

Clerk handles sign-in. `middleware.ts` runs Clerk's `authMiddleware` on every route, and the dashboard layouts redirect anyone who doesn't own the store in the URL.

### Stack

| Area         | Library                                                                  |
| ------------ | ------------------------------------------------------------------------ |
| Framework    | Next.js 14 (App Router), React 18, TypeScript                            |
| Auth         | Clerk (`@clerk/nextjs` 4)                                                |
| Database     | PostgreSQL through Prisma 5 (`relationMode = "prisma"`)                  |
| Payments     | Stripe (`stripe` 14, API version `2023-10-16`)                           |
| Images       | Cloudinary upload widget (`next-cloudinary`), rendered with `next/image` |
| UI           | Tailwind CSS, shadcn/ui, Radix UI, lucide-react, cmdk                    |
| Forms        | react-hook-form with zod                                                 |
| Tables       | TanStack Table                                                           |
| Client state | Zustand (create-store modal)                                             |
| Charts       | Recharts                                                                 |
| Other        | axios, date-fns, react-toastify                                          |

### Data model

Defined in `prisma/schema.prisma`. All IDs are UUIDs, and every model has `created_at` and `updated_at`.

| Model        | Key fields                                              | Relations                                                                           |
| ------------ | ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `Store`      | `name`, `user_id` (Clerk user ID)                       | has many billboards, categories, sizes, colors, products, orders                    |
| `Billboard`  | `label`, `image_url`                                    | belongs to a store, has many categories                                             |
| `Category`   | `name`                                                  | belongs to a store and a billboard, has many products                               |
| `Size`       | `name`, `value`                                         | belongs to a store, has many products                                               |
| `Color`      | `name`, `value` (hex)                                   | belongs to a store, has many products                                               |
| `Product`    | `name`, `price` (integer), `is_featured`, `is_archived` | belongs to a store, a category, a size and a color, has many images and order items |
| `Image`      | `url`                                                   | belongs to a product (deleted with it)                                              |
| `Order`      | `is_paid`, `phone`, `address`                           | belongs to a store, has many order items                                            |
| `OrderItems` | none beyond the keys                                    | joins an order to a product                                                         |

### API routes

`middleware.ts` makes the catalog, checkout and webhook paths public, so the storefront calls them without signing in. The write handlers check the Clerk session and store ownership themselves.

| Route                                       | Public        | Signed-in writes    | Notes                                                                                                                                                                                                                                                                                        |
| ------------------------------------------- | ------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/stores`                               |               | POST                | Body: `name`                                                                                                                                                                                                                                                                                 |
| `/api/stores/{storeId}`                     |               | PATCH, DELETE       | PATCH body: `name`                                                                                                                                                                                                                                                                           |
| `/api/{storeId}/billboards[/{billboardId}]` | GET           | POST, PATCH, DELETE | Body: `label`, `image_url`                                                                                                                                                                                                                                                                   |
| `/api/{storeId}/categories[/{categoryId}]`  | GET           | POST, PATCH, DELETE | Body: `name`, `billboardId`. GET by ID includes the billboard                                                                                                                                                                                                                                |
| `/api/{storeId}/sizes[/{sizeId}]`           | GET           | POST, PATCH, DELETE | Body: `name`, `value`                                                                                                                                                                                                                                                                        |
| `/api/{storeId}/colors[/{colorId}]`         | GET           | POST, PATCH, DELETE | Body: `name`, `value`                                                                                                                                                                                                                                                                        |
| `/api/{storeId}/products[/{productId}]`     | GET           | POST, PATCH, DELETE | Body: `name`, `price`, `categoryId`, `sizeId`, `colorId`, `images`, `isFeatured`, `isArchived`. The list holds non-archived products, newest first, filtered by `categoryId`, `colorId`, `sizeId` and `isFeatured`. GET includes images, category, size and color. PATCH replaces the images |
| `/api/{storeId}/checkout`                   | POST, OPTIONS |                     | Body: `productIds`. Returns `{ url }` for Stripe Checkout. Sends `Access-Control-Allow-Origin: *`                                                                                                                                                                                            |
| `/api/webhook`                              | POST          |                     | Verifies the Stripe signature and handles `checkout.session.completed`                                                                                                                                                                                                                       |

### Payment flow

```mermaid
sequenceDiagram
    participant Shopper
    participant Storefront
    participant Admin as Admin API
    participant DB as PostgreSQL
    participant Stripe
    Shopper->>Storefront: Checkout
    Storefront->>Admin: POST /api/{storeId}/checkout (product IDs)
    Admin->>DB: Save Order (is_paid = false) and its items
    Admin->>Stripe: Create Checkout Session (metadata.orderId)
    Admin-->>Storefront: { url }
    Storefront-->>Shopper: Redirect to Stripe Checkout
    Shopper->>Stripe: Pay by card
    Stripe->>Admin: POST /api/webhook (signed checkout.session.completed)
    Admin->>DB: Mark order paid, save address and phone, archive its products
    Stripe-->>Shopper: Back to /cart?success=1
```

1. The storefront posts product IDs to `/api/{storeId}/checkout`.
2. The route keeps the ones that belong to this store and are not archived (400 if none are left), then saves an `Order` with `is_paid = false` and one `OrderItems` row per product.
3. It creates a Stripe Checkout Session in `payment` mode with one line item per product (quantity 1, USD, `price * 100` cents). The session collects the billing address and phone, stores the order ID in `metadata.orderId`, and returns the customer to `{FRONTEND_STORE_URL}/cart?success=1` or `{FRONTEND_STORE_URL}/cart?canceled=1`.
4. When the payment completes, Stripe calls `/api/webhook`. The route verifies the signature with `STRIPE_WEBHOOK_SECRET`, saves `is_paid`, `address` and `phone` on the order, and archives every product in it, which takes them out of the public product list.

## Getting started

### Prerequisites

- Node.js 18.17 or later (required by Next.js 14) and npm
- A PostgreSQL database. The included `docker-compose.yml` starts one locally: `docker compose up -d`
- A Clerk application
- A Stripe account (test mode works) and, for local webhooks, the [Stripe CLI](https://stripe.com/docs/stripe-cli)
- A Cloudinary account with an unsigned upload preset

### Environment variables

Create a `.env` file in the project root. It is listed in `.gitignore`.

| Variable                               | Used by                               | Purpose                                                                                                                                  |
| -------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                         | `prisma/schema.prisma`                | PostgreSQL connection string, e.g. `postgresql://storehouse:storehouse@localhost:5432/storehouse` with the included `docker-compose.yml` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`    | `@clerk/nextjs`                       | Clerk publishable key                                                                                                                    |
| `CLERK_SECRET_KEY`                     | `@clerk/nextjs`                       | Clerk secret key                                                                                                                         |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`        | `@clerk/nextjs`                       | Optional. Set to `/sign-in` to use the app's own sign-in page instead of Clerk's hosted page                                             |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL`        | `@clerk/nextjs`                       | Optional. Set to `/sign-up` for the same reason                                                                                          |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`    | `next-cloudinary`                     | Cloudinary cloud name for the upload widget                                                                                              |
| `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET` | `components/ui/image-upload.tsx`      | Name of an unsigned upload preset in your Cloudinary account (Settings, Upload, Upload presets)                                          |
| `STRIPE_API_KEY`                       | `lib/stripe.ts`                       | Stripe secret key                                                                                                                        |
| `STRIPE_WEBHOOK_SECRET`                | `app/api/webhook/route.ts`            | Signing secret for verifying webhook events                                                                                              |
| `FRONTEND_STORE_URL`                   | `app/api/[storeId]/checkout/route.ts` | Base URL of the storefront, used for the Stripe success and cancel redirects                                                             |

### Install and run

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

`npm install` already runs `prisma generate` through the `postinstall` script, so the second command only matters after a schema change. `prisma db push` creates the tables from `DATABASE_URL`, since the repository has no migrations folder.

The dashboard runs at http://localhost:3000. After signing in you are asked to create your first store.

Other scripts: `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`, `npm test`.

### Stripe webhooks in development

Orders turn paid only through the webhook, so forward Stripe's events to your local server:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/webhook
```

`stripe listen` prints a signing secret that starts with `whsec_`. Put it in `STRIPE_WEBHOOK_SECRET` and restart the dev server.

### Connecting the storefront

The storefront needs a store's API base URL, `http://localhost:3000/api/{storeId}`, which the settings page shows under the label `NEXT_PUBLIC_API_URL`. Set `FRONTEND_STORE_URL` here to the storefront's URL so Stripe sends customers back to it.

## Tests and CI

```bash
npm test
```

32 tests in 6 files in [`tests/`](tests), run by Vitest in Node. They need no database, Clerk or Stripe account because Prisma, Clerk's `auth()`, the Stripe client and `next/headers` are mocked.

| Suite                                                          | What it checks                                                                                                                                                                                         |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`tests/api/products.test.ts`](tests/api/products.test.ts)     | Create: 401 when signed out, 400 naming the missing field, 404 for someone else's store, whole-number price and image URLs. List: only products for sale, newest first, with every filter              |
| [`tests/api/checkout.test.ts`](tests/api/checkout.test.ts)     | Empty carts are refused, only this store's unarchived products are sold, the unpaid order holds them, and the Stripe session is priced in cents and carries the order ID. CORS headers on every answer |
| [`tests/api/webhook.test.ts`](tests/api/webhook.test.ts)       | A bad signature gets a 400, a completed checkout marks the order paid with address and phone and archives the sold products, other events are ignored                                                  |
| [`tests/api/categories.test.ts`](tests/api/categories.test.ts) | One category comes with its billboard, so the storefront can show the cover                                                                                                                            |
| [`tests/actions.test.ts`](tests/actions.test.ts)               | Overview figures: revenue from paid orders only, all twelve months in the chart, paid orders as sales, unarchived products as stock                                                                    |
| [`tests/product-body.test.ts`](tests/product-body.test.ts)     | The shared product validation in [`lib/product-body.ts`](lib/product-body.ts)                                                                                                                          |

**CI.** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs on every push to `main` and on pull requests: `npm ci`, `npm run lint`, `npm run typecheck` and `npm test` on Node 22. It uses no secrets.

## Notes and limitations

- **CORS headers** are set only on the checkout route.
- **Prices are whole numbers.** `Product.price` is an integer, the currency is fixed to USD, and every product sells with quantity 1.
- **The revenue chart ignores the year.** Orders are grouped by calendar month only, so March of two different years adds up. Revenue is the sum of product prices in paid orders.
- **Deleting a store** fails while it still has related records, because only `Image` cascades. The settings page asks the user to remove products and categories first.
