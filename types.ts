export type MenuItemCategory = "sauce" | "topping";

export interface MenuItem {
  id: string;
  name: string;
  slug: string;
  category: MenuItemCategory;
  color: string;
  is_available: boolean;
  sort_order: number;
  created_at: string;
}

export type OrderStatus = "pending" | "in_progress" | "done";

export interface Order {
  id: string;
  guest_name: string;
  sauce: string | null;
  sauce_slug: string | null;
  has_cheese: boolean;
  toppings: string[];
  topping_slugs: string[];
  status: OrderStatus;
  created_at: string;
  updated_at: string;
}

export interface ToppingRenderItem {
  slug: string;
  name: string;
  color?: string;
}

export const STORAGE_ORDER_ID_KEY = "pizza_night_order_id";

export function slugifyIngredient(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || `item-${Date.now()}`;
}

export function formatOrderTime(isoString: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(isoString));
  } catch {
    return "";
  }
}

export function formatRelativeTime(isoString: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoString).getTime()) / 1000));
  if (diffSec < 45) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  return remMin > 0 ? `${diffHr}h ${remMin}m ago` : `${diffHr}h ago`;
}
