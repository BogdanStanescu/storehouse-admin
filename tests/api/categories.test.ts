import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/[storeId]/categories/[categoryId]/route";

const { categoryFindUnique } = vi.hoisted(() => ({
  categoryFindUnique: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  default: { category: { findUnique: categoryFindUnique } },
}));

const billboard = {
  id: "billboard-1",
  label: "Evening wear",
  image_url: "https://res.cloudinary.test/evening.jpg",
};

describe("GET /api/[storeId]/categories/[categoryId]", () => {
  beforeEach(() => {
    categoryFindUnique.mockImplementation(({ include }) =>
      Promise.resolve({
        id: "category-1",
        name: "Evening",
        billboard_id: billboard.id,
        ...(include?.billboard && { billboard }),
      }),
    );
  });

  it("includes the billboard, so the storefront can show the category cover", async () => {
    const response = await GET(
      new Request("http://localhost/api/store-1/categories/category-1"),
      {
        params: { categoryId: "category-1" },
      },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      billboard: { image_url: billboard.image_url },
    });
  });
});
