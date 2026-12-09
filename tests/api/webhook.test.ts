import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhook/route";

const { constructEvent, orderUpdate, productUpdateMany } = vi.hoisted(() => ({
  constructEvent: vi.fn(),
  orderUpdate: vi.fn(),
  productUpdateMany: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: () => new Headers({ "Stripe-Signature": "t=1,v1=signature" }),
}));
vi.mock("@/lib/stripe", () => ({ stripe: { webhooks: { constructEvent } } }));
vi.mock("@/lib/prisma", () => ({
  default: {
    order: { update: orderUpdate },
    product: { updateMany: productUpdateMany },
  },
}));

const completedCheckout = {
  type: "checkout.session.completed",
  data: {
    object: {
      metadata: { orderId: "order-1" },
      customer_details: {
        phone: "+12015550123",
        address: {
          line1: "1 Example Street",
          line2: null,
          city: "London",
          state: null,
          postal_code: "EC1A 1BB",
          country: "GB",
        },
      },
    },
  },
};

const deliver = () =>
  POST(
    new Request("http://localhost/api/webhook", {
      method: "POST",
      body: "raw-event",
    }),
  );

describe("POST /api/webhook", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_test");
    constructEvent.mockReturnValue(completedCheckout);
    orderUpdate.mockResolvedValue({
      items: [{ product_id: "gown" }, { product_id: "shirt" }],
    });
  });

  it("verifies the raw body against the Stripe signature and the webhook secret", async () => {
    await deliver();

    expect(constructEvent).toHaveBeenCalledWith(
      "raw-event",
      "t=1,v1=signature",
      "whsec_test",
    );
  });

  it("answers 400 and changes nothing when the signature does not verify", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    constructEvent.mockImplementation(() => {
      throw new Error("No signatures found matching the expected signature");
    });

    const response = await deliver();

    expect(response.status).toBe(400);
    expect(orderUpdate).not.toHaveBeenCalled();
  });

  it("marks the order paid with the customer's address and phone", async () => {
    const response = await deliver();

    expect(response.status).toBe(200);
    expect(orderUpdate).toHaveBeenCalledWith({
      where: { id: "order-1" },
      data: {
        is_paid: true,
        address: "1 Example Street, London, EC1A 1BB, GB",
        phone: "+12015550123",
      },
      include: { items: true },
    });
  });

  it("archives the products that were sold", async () => {
    await deliver();

    expect(productUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: ["gown", "shirt"] } },
      data: { is_archived: true },
    });
  });

  it("ignores other event types", async () => {
    constructEvent.mockReturnValue({
      ...completedCheckout,
      type: "charge.refunded",
    });

    const response = await deliver();

    expect(response.status).toBe(200);
    expect(orderUpdate).not.toHaveBeenCalled();
    expect(productUpdateMany).not.toHaveBeenCalled();
  });
});
