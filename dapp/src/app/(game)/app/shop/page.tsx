import type { Metadata } from "next";
import { Suspense } from "react";
import { Shop } from "@/components/shop/Shop";

export const metadata: Metadata = { title: "Shop" };

export default function ShopPage() {
  return <Suspense><Shop /></Suspense>;
}
