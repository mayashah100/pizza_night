"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { MenuPrepDrawer } from "@/components/MenuPrepDrawer";
import { PizzaSvg } from "@/components/PizzaSvg";
import { SetupNotice } from "@/components/SetupNotice";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { playKitchenPing, unlockAudio } from "@/lib/sound";
import {
  formatOrderTime,
  formatRelativeTime,
  type MenuItem,
  type Order,
  type OrderStatus,
  type ToppingRenderItem,
} from "@/lib/types";

export function KitchenDashboard() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [connectionLive, setConnectionLive] = useState(true);
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  // Refresh relative timestamps every 30s
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const fetchOrders = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data, error } = await supabase
      .from("orders")
      .select("*")
      .order("created_at", { ascending: true });

    if (!error && data) {
      setOrders(data as Order[]);
    }
  }, []);

  const fetchMenuItems = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (!error && data) {
      setMenuItems(data as MenuItem[]);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;

    const loadAll = async () => {
      await Promise.all([fetchOrders(), fetchMenuItems()]);
      if (!cancelled) setLoading(false);
    };

    void loadAll();

    const ordersChannel = supabase
      .channel("kitchen-orders-live")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "orders",
        },
        (payload) => {
          const incoming = payload.new as Order;
          setOrders((prev) => {
            if (prev.some((o) => o.id === incoming.id)) return prev;
            const next = [...prev, incoming];
            next.sort(
              (a, b) =>
                new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
            );
            return next;
          });
          if (soundEnabledRef.current) {
            playKitchenPing();
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
        },
        (payload) => {
          const updated = payload.new as Order;
          setOrders((prev) =>
            prev.map((order) => (order.id === updated.id ? updated : order))
          );
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "orders",
        },
        (payload) => {
          const deletedId = (payload.old as { id?: string } | null)?.id;
          if (!deletedId) return;
          setOrders((prev) => prev.filter((order) => order.id !== deletedId));
        }
      )
      .subscribe((status) => {
        setConnectionLive(status === "SUBSCRIBED");
      });

    const menuChannel = supabase
      .channel("kitchen-menu-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "menu_items",
        },
        () => {
          void fetchMenuItems();
        }
      )
      .subscribe();

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void fetchOrders();
        void fetchMenuItems();
      }
    };

    window.addEventListener("focus", handleVisibility);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleVisibility);
      document.removeEventListener("visibilitychange", handleVisibility);
      void supabase.removeChannel(ordersChannel);
      void supabase.removeChannel(menuChannel);
    };
  }, [fetchMenuItems, fetchOrders]);

  const menuColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of menuItems) {
      map.set(item.slug, item.color);
      map.set(item.name.toLowerCase(), item.color);
    }
    return map;
  }, [menuItems]);

  // Assign stable FIFO ticket numbers (#1, #2, #3...) based on chronological order
  const orderNumberMap = useMemo(() => {
    const map = new Map<string, number>();
    orders.forEach((order, index) => {
      map.set(order.id, index + 1);
    });
    return map;
  }, [orders]);

  // Active orders strictly chronological (oldest-first / FIFO)
  const activeOrders = useMemo(
    () => orders.filter((order) => order.status !== "done"),
    [orders]
  );

  // Completed orders moved to bottom section (also oldest-first or most recent first — keep FIFO consistent)
  const completedOrders = useMemo(
    () => orders.filter((order) => order.status === "done"),
    [orders]
  );

  const inOvenCount = useMemo(
    () => activeOrders.filter((o) => o.status === "in_progress").length,
    [activeOrders]
  );

  const updateOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const prevStatus = order.status;
    setErrorBanner(null);
    setUpdatingIds((prev) => ({ ...prev, [order.id]: true }));

    // Optimistic update for snappy kitchen counter tapping
    setOrders((prev) =>
      prev.map((o) => (o.id === order.id ? { ...o, status: nextStatus } : o))
    );

    const { error } = await supabase
      .from("orders")
      .update({ status: nextStatus })
      .eq("id", order.id);

    if (error) {
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: prevStatus } : o))
      );
      setErrorBanner(`Couldn't update ${order.guest_name}'s order. Please tap again.`);
    }

    setUpdatingIds((prev) => {
      const next = { ...prev };
      delete next[order.id];
      return next;
    });
  };

  const handleToggleInProgress = (order: Order) => {
    const nextStatus: OrderStatus =
      order.status === "in_progress" ? "pending" : "in_progress";
    void updateOrderStatus(order, nextStatus);
  };

  const handleToggleDone = (order: Order) => {
    const nextStatus: OrderStatus =
      order.status === "done" ? "in_progress" : "done";
    void updateOrderStatus(order, nextStatus);
  };

  const handleToggleSound = () => {
    if (!soundEnabled) {
      unlockAudio();
      playKitchenPing();
    }
    setSoundEnabled((prev) => !prev);
  };

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  const renderOrderCard = (order: Order, dimmed: boolean) => {
    const ticketNum = orderNumberMap.get(order.id) ?? 1;
    const isInOven = order.status === "in_progress";
    const isDone = order.status === "done";
    const isBusy = Boolean(updatingIds[order.id]);

    const toppingItems: ToppingRenderItem[] = (order.toppings ?? []).map(
      (name, idx) => {
        const slug =
          order.topping_slugs?.[idx] ?? name.toLowerCase().replace(/\s+/g, "-");
        return {
          slug,
          name,
          color: menuColorMap.get(slug) ?? menuColorMap.get(name.toLowerCase()),
        };
      }
    );

    const sauceColor =
      (order.sauce_slug ? menuColorMap.get(order.sauce_slug) : undefined) ??
      (order.sauce ? menuColorMap.get(order.sauce.toLowerCase()) : undefined) ??
      null;

    return (
      <article
        key={order.id}
        className={`rounded-3xl border-2 p-5 transition-all ${
          dimmed
            ? "bg-cream-50/75 border-cream-300/80 opacity-65 hover:opacity-95"
            : isInOven
              ? "bg-white border-tomato-500 shadow-warm"
              : "bg-white border-cream-300 shadow-warm-sm"
        }`}
      >
        {/* Top Row: Bold Guest Name + Timestamp + Compact Pizza Preview */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center rounded-lg bg-cream-200 px-2 py-0.5 text-xs font-extrabold text-espresso-700">
                #{ticketNum}
              </span>
              <h3 className="font-display text-2xl font-extrabold text-espresso-900 truncate">
                {order.guest_name}
              </h3>
            </div>

            <div className="mt-1 flex items-center flex-wrap gap-2 text-xs font-medium text-espresso-500">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {formatOrderTime(order.created_at)}
              </span>
              <span>·</span>
              <span>{formatRelativeTime(order.created_at, nowMs)}</span>

              {isInOven && (
                <span className="inline-flex items-center gap-1 rounded-full bg-tomato-50 border border-tomato-100 px-2.5 py-0.5 text-[11px] font-bold text-tomato-600">
                  <Flame className="w-3 h-3" />
                  In the Oven
                </span>
              )}
              {isDone && (
                <span className="inline-flex items-center gap-1 rounded-full bg-basil-50 border border-basil-100 px-2.5 py-0.5 text-[11px] font-bold text-basil-700">
                  <CheckCircle2 className="w-3 h-3" />
                  Done
                </span>
              )}
            </div>
          </div>

          <div className="shrink-0">
            <PizzaSvg
              sauceSlug={order.sauce_slug ?? order.sauce}
              sauceName={order.sauce}
              sauceColor={sauceColor}
              hasCheese={order.has_cheese}
              toppings={toppingItems}
              spinning={false}
              sizeClassName="w-14 h-14"
            />
          </div>
        </div>

        {/* Bullet Point Order Specs (Sauce, Cheese Status, Toppings) */}
        <ul className="mt-4 space-y-1.5 rounded-2xl bg-cream-100/80 border border-cream-200 px-4 py-3.5 text-base text-espresso-900 list-disc list-inside marker:text-tomato-500">
          <li>
            <span className="font-semibold text-espresso-700">Sauce:</span>{" "}
            <span className="font-bold">
              {order.sauce ? order.sauce : "No Sauce"}
            </span>
          </li>
          <li>
            <span className="font-semibold text-espresso-700">Cheese:</span>{" "}
            {order.has_cheese ? (
              <span className="font-bold text-espresso-900">Cheddar</span>
            ) : (
              <span className="inline-block rounded-md bg-tomato-100 px-2 py-0.5 text-sm font-extrabold text-tomato-700">
                No Cheese
              </span>
            )}
          </li>
          {order.toppings && order.toppings.length > 0 ? (
            order.toppings.map((topping) => (
              <li key={topping} className="font-semibold">
                {topping}
              </li>
            ))
          ) : (
            <li className="text-espresso-500 italic text-sm">
              No extra toppings
            </li>
          )}
        </ul>

        {/* Large, Easy-to-Tap Status Controls */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {/* In Progress (In the Oven) Checkbox/Toggle */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleToggleInProgress(order)}
            aria-pressed={isInOven}
            className={`flex items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-3.5 text-sm sm:text-base font-bold transition active:scale-[0.98] disabled:opacity-60 ${
              isInOven
                ? "border-tomato-500 bg-tomato-500 text-white shadow-warm-sm"
                : "border-cream-300 bg-cream-50 text-espresso-900 hover:border-tomato-500/60 hover:bg-tomato-50/60"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                isInOven
                  ? "border-white bg-white text-tomato-600"
                  : "border-espresso-500/40 bg-white"
              }`}
            >
              {isInOven && <Check className="w-3.5 h-3.5 stroke-[3.5]" />}
            </span>
            <span>In Progress</span>
          </button>

          {/* Done Button / Checkbox */}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleToggleDone(order)}
            aria-pressed={isDone}
            className={`flex items-center justify-center gap-2.5 rounded-2xl border-2 px-4 py-3.5 text-sm sm:text-base font-bold transition active:scale-[0.98] disabled:opacity-60 ${
              isDone
                ? "border-basil-600 bg-basil-600 text-white shadow-warm-sm"
                : "border-basil-600/40 bg-basil-50 text-basil-700 hover:bg-basil-600 hover:text-white hover:border-basil-600"
            }`}
          >
            <span
              aria-hidden="true"
              className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 ${
                isDone
                  ? "border-white bg-white text-basil-700"
                  : "border-basil-600/50 bg-white"
              }`}
            >
              {isDone && <Check className="w-3.5 h-3.5 stroke-[3.5]" />}
            </span>
            <span>Done</span>
          </button>
        </div>
      </article>
    );
  };

  return (
    <main className="min-h-[100dvh] bg-cream-100 pb-16">
      {/* Sticky Top Kitchen Control Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-cream-300 shadow-warm-sm">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-tomato-500 text-white flex items-center justify-center shadow-warm-sm shrink-0">
              <ChefHat className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-espresso-900 leading-none">
                  Kitchen Queue
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 border border-cream-300 px-2.5 py-0.5 text-[11px] font-bold text-espresso-700">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      connectionLive ? "bg-basil-600 animate-pulse" : "bg-crust-500"
                    }`}
                  />
                  {connectionLive ? "Live" : "Reconnecting"}
                </span>
              </div>
              <p className="text-xs font-medium text-espresso-500 mt-1">
                {activeOrders.length} active · {inOvenCount} in oven ·{" "}
                {completedOrders.length} done
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Optional new-order chime toggle */}
            <button
              type="button"
              onClick={handleToggleSound}
              title={
                soundEnabled
                  ? "Mute new order bell"
                  : "Enable bell sound for new orders"
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                soundEnabled
                  ? "border-basil-600 bg-basil-50 text-basil-700"
                  : "border-cream-300 bg-cream-50 text-espresso-700 hover:bg-cream-200/60"
              }`}
            >
              {soundEnabled ? (
                <Bell className="w-4 h-4" />
              ) : (
                <BellOff className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? "Bell On" : "Bell Off"}
              </span>
            </button>

            {/* Manual sync button */}
            <button
              type="button"
              onClick={() => {
                void fetchOrders();
                void fetchMenuItems();
              }}
              aria-label="Refresh orders"
              className="p-2.5 rounded-xl border border-cream-300 bg-cream-50 text-espresso-700 hover:bg-cream-200/60 transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            {/* Menu Prep Drawer Trigger */}
            <button
              type="button"
              onClick={() => setMenuDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-espresso-900 px-4 py-2.5 text-sm font-bold text-white shadow-warm-sm hover:bg-espresso-700 active:scale-[0.98] transition"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Menu Prep</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6 pt-6 space-y-10">
        {errorBanner && (
          <div className="rounded-2xl bg-tomato-50 border border-tomato-100 px-4 py-3 text-sm font-semibold text-tomato-700">
            {errorBanner}
          </div>
        )}

        {/* ACTIVE ORDERS QUEUE (FIFO - Oldest First) */}
        <section aria-labelledby="active-queue-heading">
          <div className="flex items-center justify-between mb-4">
            <h2
              id="active-queue-heading"
              className="font-display text-2xl font-bold text-espresso-900 flex items-center gap-2"
            >
              <span>Active Orders</span>
              <span className="inline-flex items-center justify-center rounded-full bg-tomato-500 px-2.5 py-0.5 text-sm font-sans font-bold text-white">
                {activeOrders.length}
              </span>
            </h2>
            <span className="text-xs font-semibold text-espresso-500">
              Oldest first (FIFO)
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-64 rounded-3xl bg-cream-200/70 animate-pulse"
                />
              ))}
            </div>
          ) : activeOrders.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-cream-300 bg-white/70 px-6 py-14 text-center">
              <div className="mx-auto mb-3 w-14 h-14 rounded-2xl bg-cream-200 text-espresso-700 flex items-center justify-center">
                <Flame className="w-7 h-7 text-tomato-500" />
              </div>
              <h3 className="font-display text-xl font-bold text-espresso-900">
                All caught up!
              </h3>
              <p className="mt-1 text-sm text-espresso-500 max-w-sm mx-auto">
                New guest orders will pop up right here automatically as soon as
                they tap &ldquo;Yes!&rdquo; on their phone.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeOrders.map((order) => renderOrderCard(order, false))}
            </div>
          )}
        </section>

        {/* COMPLETED ORDERS SECTION (Visually Dimmed at Bottom) */}
        {completedOrders.length > 0 && (
          <section
            aria-labelledby="completed-orders-heading"
            className="pt-6 border-t-2 border-cream-300/80"
          >
            <div className="flex items-center justify-between mb-4">
              <h2
                id="completed-orders-heading"
                className="font-display text-xl font-bold text-espresso-700 flex items-center gap-2"
              >
                <CheckCircle2 className="w-5 h-5 text-basil-600" />
                <span>Completed</span>
                <span className="inline-flex items-center justify-center rounded-full bg-cream-200 px-2.5 py-0.5 text-xs font-sans font-bold text-espresso-700">
                  {completedOrders.length}
                </span>
              </h2>
              <span className="text-xs text-espresso-500">
                Tap Done again to reopen an order
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {completedOrders.map((order) => renderOrderCard(order, true))}
            </div>
          </section>
        )}
      </div>

      {/* Menu Prep Slide-Over Drawer */}
      <MenuPrepDrawer
        open={menuDrawerOpen}
        onClose={() => setMenuDrawerOpen(false)}
        menuItems={menuItems}
        onMenuUpdated={fetchMenuItems}
      />
    </main>
  );
}
