import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getGraphRevenue,
  getSalesCount,
  getStockCount,
  getTotalRevenue,
} from "@/actions";

const { orderCount, orderFindMany, productCount } = vi.hoisted(() => ({
  orderCount: vi.fn(),
  orderFindMany: vi.fn(),
  productCount: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    order: { count: orderCount, findMany: orderFindMany },
    product: { count: productCount },
  },
}));

const paidOrder = (createdAt: string, prices: number[]) => ({
  created_at: new Date(createdAt),
  items: prices.map((price) => ({ product: { price } })),
});

const paidOrdersQuery = {
  where: { store_id: "store-1", is_paid: true },
  include: { items: { include: { product: true } } },
};

describe("dashboard figures", () => {
  beforeEach(() => {
    orderFindMany.mockResolvedValue([
      paidOrder("2026-03-04T10:00:00Z", [130, 50]),
      paidOrder("2026-03-20T10:00:00Z", [35]),
      paidOrder("2026-11-02T10:00:00Z", [30]),
    ]);
  });

  it("adds up the product prices of the store's paid orders", async () => {
    await expect(getTotalRevenue("store-1")).resolves.toBe(245);
    expect(orderFindMany).toHaveBeenCalledWith(paidOrdersQuery);
  });

  it("groups paid revenue by month, with every month present", async () => {
    const graph = await getGraphRevenue("store-1");

    expect(graph).toHaveLength(12);
    expect(graph.map(({ name }) => name)).toEqual([
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ]);
    expect(graph[2]).toEqual({ name: "Mar", total: 215 });
    expect(graph[10]).toEqual({ name: "Nov", total: 30 });
    expect(graph[0].total).toBe(0);
    expect(orderFindMany).toHaveBeenCalledWith(paidOrdersQuery);
  });

  it("counts only paid orders as sales", async () => {
    orderCount.mockResolvedValue(4);

    await expect(getSalesCount("store-1")).resolves.toBe(4);
    expect(orderCount).toHaveBeenCalledWith({
      where: { store_id: "store-1", is_paid: true },
    });
  });

  it("counts only products that are not archived as stock", async () => {
    productCount.mockResolvedValue(8);

    await expect(getStockCount("store-1")).resolves.toBe(8);
    expect(productCount).toHaveBeenCalledWith({
      where: { store_id: "store-1", is_archived: false },
    });
  });
});
