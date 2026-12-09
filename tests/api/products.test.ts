import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/[storeId]/products/route";

const { auth, productCreate, productFindMany, storeFindUnique } = vi.hoisted(
  () => ({
    auth: vi.fn(),
    productCreate: vi.fn(),
    productFindMany: vi.fn(),
    storeFindUnique: vi.fn(),
  }),
);

vi.mock("@clerk/nextjs", () => ({ auth }));
vi.mock("@/lib/prisma", () => ({
  default: {
    product: { create: productCreate, findMany: productFindMany },
    store: { findUnique: storeFindUnique },
  },
}));

const params = { params: { storeId: "store-1" } };

const product = {
  name: "Black Evening Gown",
  price: "130",
  categoryId: "category-1",
  colorId: "color-1",
  sizeId: "size-1",
  images: [{ url: "https://res.cloudinary.test/gown.jpg" }],
  isFeatured: true,
  isArchived: false,
};

const post = (body: object) =>
  POST(
    new Request("http://localhost/api/store-1/products", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    params,
  );

describe("POST /api/[storeId]/products", () => {
  beforeEach(() => {
    auth.mockReturnValue({ userId: "user-1" });
    storeFindUnique.mockResolvedValue({ id: "store-1" });
    productCreate.mockResolvedValue({ id: "product-1" });
  });

  it("answers 401 when nobody is signed in", async () => {
    auth.mockReturnValue({ userId: null });

    const response = await post(product);

    expect(response.status).toBe(401);
    expect(productCreate).not.toHaveBeenCalled();
  });

  it.each([
    ["name", { ...product, name: "" }],
    ["price", { ...product, price: "" }],
    ["images", { ...product, images: [] }],
  ])(
    "answers 400 without creating anything when %s is missing",
    async (field, body) => {
      const response = await post(body);

      expect(response.status).toBe(400);
      await expect(response.text()).resolves.toBe(`${field} is required`);
      expect(productCreate).not.toHaveBeenCalled();
    },
  );

  it("answers 404 when the store does not belong to the signed-in user", async () => {
    storeFindUnique.mockResolvedValue(null);

    const response = await post(product);

    expect(response.status).toBe(404);
    expect(storeFindUnique).toHaveBeenCalledWith({
      where: { id: "store-1", user_id: "user-1" },
    });
    expect(productCreate).not.toHaveBeenCalled();
  });

  it("creates the product in the store with a whole-number price and its images", async () => {
    const response = await post({
      ...product,
      images: [{ url: "https://res.cloudinary.test/gown.jpg", id: "ignored" }],
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ id: "product-1" });
    expect(productCreate).toHaveBeenCalledWith({
      data: {
        name: "Black Evening Gown",
        price: 130,
        category_id: "category-1",
        color_id: "color-1",
        size_id: "size-1",
        is_featured: true,
        is_archived: false,
        store_id: "store-1",
        images: {
          createMany: {
            data: [{ url: "https://res.cloudinary.test/gown.jpg" }],
          },
        },
      },
    });
  });
});

describe("GET /api/[storeId]/products", () => {
  beforeEach(() => {
    productFindMany.mockResolvedValue([{ id: "product-1" }]);
  });

  const get = (query: string) =>
    GET(new Request(`http://localhost/api/store-1/products${query}`), params);

  it("lists the store's products that are for sale, newest first", async () => {
    const response = await get("");

    await expect(response.json()).resolves.toEqual([{ id: "product-1" }]);
    expect(productFindMany).toHaveBeenCalledWith({
      where: {
        store_id: "store-1",
        category_id: undefined,
        color_id: undefined,
        size_id: undefined,
        is_featured: undefined,
        is_archived: false,
      },
      include: { images: true, category: true, color: true, size: true },
      orderBy: { created_at: "desc" },
    });
  });

  it("filters by category, colour, size and featured flag from the query string", async () => {
    await get("?categoryId=dresses&colorId=black&sizeId=m&isFeatured=true");

    expect(productFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          store_id: "store-1",
          category_id: "dresses",
          color_id: "black",
          size_id: "m",
          is_featured: true,
          is_archived: false,
        },
      }),
    );
  });
});
