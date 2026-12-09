import { describe, expect, it } from "vitest";
import {
  findMissingProductField,
  isCompleteProductBody,
} from "@/lib/product-body";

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

describe("findMissingProductField", () => {
  it("accepts a complete product, even when it is not featured or archived", () => {
    expect(
      findMissingProductField({ ...product, isFeatured: false }),
    ).toBeUndefined();
    expect(isCompleteProductBody(product)).toBe(true);
  });

  it.each(["name", "price", "categoryId", "colorId", "sizeId"] as const)(
    "names %s when it is empty",
    (field) => {
      expect(findMissingProductField({ ...product, [field]: "" })).toBe(field);
    },
  );

  it("asks for images when there are none", () => {
    expect(findMissingProductField({ ...product, images: [] })).toBe("images");
    expect(isCompleteProductBody({ ...product, images: undefined })).toBe(
      false,
    );
  });
});
