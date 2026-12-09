import Stripe from "stripe";
import { NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import prisma from "@/lib/prisma";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(
  req: Request,
  { params }: { params: { storeId: string } },
) {
  const { productIds }: { productIds?: string[] } = await req.json();

  if (!productIds?.length) {
    return new NextResponse("Missing productIds", {
      status: 400,
      headers: corsHeaders,
    });
  }

  // Only this store's products that are still for sale can be bought.
  const products = await prisma.product.findMany({
    where: {
      id: {
        in: productIds,
      },
      store_id: params.storeId,
      is_archived: false,
    },
  });

  if (!products.length) {
    return new NextResponse("None of these products are available", {
      status: 400,
      headers: corsHeaders,
    });
  }

  const line_items: Stripe.Checkout.SessionCreateParams.LineItem[] = [];

  products.forEach((product) => {
    line_items.push({
      quantity: 1,
      price_data: {
        currency: "USD",
        product_data: {
          name: product.name,
        },

        unit_amount: +product.price * 100,
      },
    });
  });

  const order = await prisma.order.create({
    data: {
      store_id: params.storeId,
      is_paid: false,
      items: {
        create: products.map(({ id }) => ({
          product: {
            connect: {
              id,
            },
          },
        })),
      },
    },
  });

  const session = await stripe.checkout.sessions.create({
    line_items,
    mode: "payment",
    locale: "en",
    billing_address_collection: "required",
    phone_number_collection: {
      enabled: true,
    },
    success_url: `${process.env.FRONTEND_STORE_URL}/cart?success=1`,
    cancel_url: `${process.env.FRONTEND_STORE_URL}/cart?canceled=1`,
    metadata: {
      orderId: order.id,
    },
  });

  return NextResponse.json({ url: session.url }, { headers: corsHeaders });
}
