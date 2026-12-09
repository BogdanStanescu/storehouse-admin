import { beforeEach, describe, expect, it, vi } from "vitest";
import { OPTIONS, POST } from "@/app/api/[storeId]/checkout/route";

const { createSession, orderCreate, productFindMany } = vi.hoisted(() => ({
  createSession: vi.fn(),
  orderCreate: vi.fn(),
  productFindMany: vi.fn(),
}));

vi.mock("@/lib/stripe", () => ({
  stripe: { checkout: { sessions: { create: createSession } } },
}));
vi.mock("@/lib/prisma", () => ({
  default: {
    order: { create: orderCreate },
    product: { findMany: productFindMany },
  },
}));

const params = { params: { storeId: "store-1" } };

const checkout = (body: object) =>
  POST(
    new Request("http://localhost/api/store-1/checkout", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    params,
  );

describe("POST /api/[storeId]/checkout", () => {
  beforeEach(() => {
    vi.stubEnv("FRONTEND_STORE_URL", "https://store.test");
    productFindMany.mockResolvedValue([
      { id: "gown", name: "Black Evening Gown", price: 130 },
      { id: "shirt", name: "Red Check Shirt", price: 35 },
    ]);
    orderCreate.mockResolvedValue({ id: "order-1" });
    createSession.mockResolvedValue({ url: "https://checkout.stripe.test/s" });
  });

  it.each([{}, { productIds: [] }])(
    "answers 400 with CORS headers when the cart is empty: %o",
    async (body) => {
      const response = await checkout(body);

      expect(response.status).toBe(400);
      expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
      expect(productFindMany).not.toHaveBeenCalled();
    },
  );

  it("only sells products of this store that are not archived", async () => {
    await checkout({ productIds: ["gown", "shirt"] });

    expect(productFindMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["gown", "shirt"] },
        store_id: "store-1",
        is_archived: false,
      },
    });
  });

  it("answers 400 without an order when none of the products is for sale", async () => {
    productFindMany.mockResolvedValue([]);

    const response = await checkout({ productIds: ["sold-out"] });

    expect(response.status).toBe(400);
    expect(orderCreate).not.toHaveBeenCalled();
    expect(createSession).not.toHaveBeenCalled();
  });

  it("creates an unpaid order with the products that were found", async () => {
    await checkout({ productIds: ["gown", "shirt", "sold-out"] });

    expect(orderCreate).toHaveBeenCalledWith({
      data: {
        store_id: "store-1",
        is_paid: false,
        items: {
          create: [
            { product: { connect: { id: "gown" } } },
            { product: { connect: { id: "shirt" } } },
          ],
        },
      },
    });
  });

  it("opens a Stripe Checkout session priced in cents and tied to the order", async () => {
    const response = await checkout({ productIds: ["gown", "shirt"] });

    await expect(response.json()).resolves.toEqual({
      url: "https://checkout.stripe.test/s",
    });
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "payment",
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "USD",
              product_data: { name: "Black Evening Gown" },
              unit_amount: 13000,
            },
          },
          {
            quantity: 1,
            price_data: {
              currency: "USD",
              product_data: { name: "Red Check Shirt" },
              unit_amount: 3500,
            },
          },
        ],
        success_url: "https://store.test/cart?success=1",
        cancel_url: "https://store.test/cart?canceled=1",
        metadata: { orderId: "order-1" },
      }),
    );
  });
});

describe("OPTIONS /api/[storeId]/checkout", () => {
  it("allows the storefront's cross-origin request", async () => {
    const response = await OPTIONS();

    expect(response.headers.get("Access-Control-Allow-Methods")).toContain(
      "POST",
    );
  });
});
