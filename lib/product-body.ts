export type ProductBody = {
  name: string;
  price: string;
  categoryId: string;
  colorId: string;
  sizeId: string;
  images: { url: string }[];
  isFeatured: boolean;
  isArchived: boolean;
};

const requiredFields = [
  "name",
  "price",
  "categoryId",
  "colorId",
  "sizeId",
] as const;

// The first required field the request left empty, or undefined when the body
// is complete. isFeatured and isArchived are optional flags.
export const findMissingProductField = (body: Partial<ProductBody>) => {
  const missingField = requiredFields.find((field) => !body[field]);

  if (missingField) {
    return missingField;
  }

  return body.images?.length ? undefined : "images";
};

export const isCompleteProductBody = (
  body: Partial<ProductBody>,
): body is ProductBody => !findMissingProductField(body);
