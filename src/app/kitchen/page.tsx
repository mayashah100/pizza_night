import type { Metadata } from "next";
import { KitchenDashboard } from "@/components/KitchenDashboard";

export const metadata: Metadata = {
  title: "Kitchen Queue · Pizza Night",
  description: "Live FIFO pizza order queue and menu prep controls for the kitchen.",
};

export default function KitchenPage() {
  return <KitchenDashboard />;
}
