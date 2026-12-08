import { authMiddleware } from "@clerk/nextjs";

// The storefront reads these routes without signing in. Writes stay protected:
// every POST, PATCH and DELETE handler checks the signed-in user owns the store.
export default authMiddleware({
  publicRoutes: [
    "/api/:storeId/billboards(.*)",
    "/api/:storeId/categories(.*)",
    "/api/:storeId/colors(.*)",
    "/api/:storeId/products(.*)",
    "/api/:storeId/sizes(.*)",
    "/api/:storeId/checkout",
    "/api/webhook",
  ],
});

export const config = {
  matcher: ["/((?!.+\\.[\\w]+$|_next).*)", "/", "/(api|trpc)(.*)"],
};
