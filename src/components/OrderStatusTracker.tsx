"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { Check, CheckCircle2, Clock, Flame, Sparkles, UtensilsCrossed } from "lucide-react";
import { PizzaSvg } from "@/components/PizzaSvg";
import { getSupabaseClient } from "@/lib/supabase";
import { playDoneChime, triggerDoneVibration } from "@/lib/sound";
import {
  formatOrderTime,
  type MenuItem,
  type Order,
  type OrderStatus,
  type ToppingRenderItem,
} from "@/lib/types";

interface OrderStatusTrackerProps {
  initialOrder: Order;
  menuItems: MenuItem[];
  onStartNewOrder: () => void;
}

const STATUS_STEPS: {
  key: OrderStatus;
  label: string;
  subtitle: string;
}[] = [
  {
    key: "pending",
    label: "Order Received",
    subtitle: "Your pizza ticket is in the kitchen queue",
  },
  {
    key: "in_progress",
    label: "In Progress (In the Oven!)",
    subtitle: "Dough stretched, toppings on — baking hot right now",
  },
  {
    key: "done",
    label: "Done!",
    subtitle: "Fresh out of the oven and ready to enjoy",
  },
];

function statusToIndex(status: OrderStatus): number {
  if (status === "in_progress") return 1;
  if (status === "done") return 2;
  return 0;
}

function fireCelebrationConfetti(): void {
  const colors = ["#E05232", "#F4C430", "#2E7D4F", "#FFF8F0", "#E68A3E"];

  void confetti({
    particleCount: 70,
    spread: 75,
    origin: { y: 0.58 },
    colors,
  });

  window.setTimeout(() => {
    void confetti({
      particleCount: 45,
      angle: 60,
      spread: 55,
      origin: { x: 0.05, y: 0.65 },
      colors,
    });
    void confetti({
      particleCount: 45,
      angle: 120,
      spread: 55,
      origin: { x: 0.95, y: 0.65 },
      colors,
    });
  }, 240);
}

export function OrderStatusTracker({
  initialOrder,
  menuItems,
  onStartNewOrder,
}: OrderStatusTrackerProps) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [connectionLive, setConnectionLive] = useState(true);
  const [confirmNewOrder, setConfirmNewOrder] = useState(false);

  const prevStatusRef = useRef<OrderStatus>(initialOrder.status);
  const hasCelebratedRef = useRef<boolean>(initialOrder.status === "done");

  useEffect(() => {
    setOrder(initialOrder);
    prevStatusRef.current = initialOrder.status;
    hasCelebratedRef.current = initialOrder.status === "done";
  }, [initialOrder]);

  // Trigger celebratory confetti, gentle chime, and vibration when status becomes "done"
  useEffect(() => {
    if (order.status === "done" && !hasCelebratedRef.current) {
      hasCelebratedRef.current = true;
      fireCelebrationConfetti();
      playDoneChime();
      triggerDoneVibration();
    }
    prevStatusRef.current = order.status;
  }, [order.status]);

  // Subscribe to real-time updates for this specific order + wake-from-sleep refetch
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const refreshOrder = async () => {
      const { data, error } = await supabase
        .from("orders")
        .select("*")
        .eq("id", initialOrder.id)
        .maybeSingle();

      if (!error && data) {
        setOrder(data as Order);
      }
    };

    const channel = supabase
      .channel(`guest-order-${initialOrder.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "orders",
          filter: `id=eq.${initialOrder.id}`,
        },
        (payload) => {
          if (payload.new) {
            setOrder(payload.new as Order);
          }
        }
      )
      .subscribe((status) => {
        setConnectionLive(status === "SUBSCRIBED");
      });

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshOrder();
      }
    };

    window.addEventListener("focus", refreshOrder);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.removeEventListener("focus", refreshOrder);
      document.removeEventListener("visibilitychange", handleVisibility);
      void supabase.removeChannel(channel);
    };
  }, [initialOrder.id]);

  // Map colors from menuItems so custom sauces/toppings keep their configured colors
  const menuColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of menuItems) {
      map.set(item.slug, item.color);
      map.set(item.name.toLowerCase(), item.color);
    }
    return map;
  }, [menuItems]);

  const toppingRenderItems: ToppingRenderItem[] = useMemo(() => {
    const slugs = order.topping_slugs ?? [];
    const names = order.toppings ?? [];
    const length = Math.max(slugs.length, names.length);
    const result: ToppingRenderItem[] = [];

    for (let i = 0; i < length; i++) {
      const name = names[i] ?? slugs[i] ?? "Topping";
      const slug = slugs[i] ?? name.toLowerCase().replace(/\s+/g, "-");
      result.push({
        slug,
        name,
        color: menuColorMap.get(slug) ?? menuColorMap.get(name.toLowerCase()),
      });
    }
    return result;
  }, [order.topping_slugs, order.toppings, menuColorMap]);

  const sauceColor =
    (order.sauce_slug ? menuColorMap.get(order.sauce_slug) : undefined) ??
    (order.sauce ? menuColorMap.get(order.sauce.toLowerCase()) : undefined) ??
    null;

  const activeIdx = statusToIndex(order.status);
  const isDone = order.status === "done";
  const isInOven = order.status === "in_progress";

  return (
    <main className="min-h-[100dvh] bg-cream-100 flex flex-col">
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col px-5 pt-6 pb-8">
        {/* Top live bar */}
        <header className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-espresso-500">
              Pizza Night Live
            </p>
            <h1 className="font-display text-2xl font-bold text-espresso-900">
              {order.guest_name}&apos;s Pizza
            </h1>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white border border-cream-300 px-3 py-1.5 text-xs font-semibold text-espresso-700 shadow-warm-sm">
            <span
              className={`h-2 w-2 rounded-full ${
                connectionLive ? "bg-basil-600 animate-pulse" : "bg-crust-500"
              }`}
            />
            {connectionLive ? "Live" : "Syncing"}
          </div>
        </header>

        {/* Celebratory Banner when Done */}
        {isDone && (
          <div className="mt-4 rounded-2xl bg-basil-600 text-white px-4 py-3.5 shadow-warm animate-fade-up flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display text-lg font-bold leading-tight">
                Your pizza is ready!
              </p>
              <p className="text-xs text-basil-50/90 mt-0.5">
                Head to the kitchen — it&apos;s fresh out of the oven!
              </p>
            </div>
          </div>
        )}

        {/* Spinning Pizza Showcase */}
        <section className="my-6 flex flex-col items-center justify-center">
          <PizzaSvg
            sauceSlug={order.sauce_slug ?? order.sauce}
            sauceName={order.sauce}
            sauceColor={sauceColor}
            hasCheese={order.has_cheese}
            toppings={toppingRenderItems}
            spinning
            spinSpeed={isDone ? "slow" : "normal"}
            sizeClassName="w-52 h-52 sm:w-56 sm:h-56"
            glowMode={isDone ? "done" : isInOven ? "oven" : "none"}
          />

          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-white border border-cream-300 px-3.5 py-1 text-xs font-medium text-espresso-500">
            <Clock className="w-3.5 h-3.5 text-tomato-500" />
            Ordered at {formatOrderTime(order.created_at)}
          </div>
        </section>

        {/* 3-Step Live Status Tracker */}
        <section className="rounded-3xl bg-white border border-cream-300 shadow-warm p-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-espresso-500 mb-4">
            Order Status
          </h2>

          <ol className="relative space-y-5">
            {STATUS_STEPS.map((step, idx) => {
              const completed = idx < activeIdx || (idx === 2 && isDone);
              const current = idx === activeIdx && !isDone;
              const isLast = idx === STATUS_STEPS.length - 1;

              return (
                <li key={step.key} className="relative flex items-start gap-3.5">
                  {/* Connecting vertical rail */}
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[15px] top-8 bottom-[-22px] w-0.5 transition-colors duration-500 ${
                        idx < activeIdx ? "bg-basil-600" : "bg-cream-300"
                      }`}
                    />
                  )}

                  {/* Step status badge */}
                  <div
                    className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all duration-300 ${
                      completed
                        ? "bg-basil-600 text-white shadow-sm"
                        : current
                          ? step.key === "in_progress"
                            ? "bg-tomato-500 text-white ring-4 ring-tomato-100"
                            : "bg-crust-500 text-white ring-4 ring-crust-100"
                          : "bg-cream-200 text-espresso-500"
                    }`}
                  >
                    {completed ? (
                      <Check className="w-4 h-4 stroke-[3]" />
                    ) : step.key === "in_progress" ? (
                      <Flame className={`w-4 h-4 ${current ? "animate-pulse" : ""}`} />
                    ) : step.key === "done" ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </div>

                  {/* Step text */}
                  <div className="pt-0.5">
                    <p
                      className={`text-sm font-bold leading-snug ${
                        completed || current ? "text-espresso-900" : "text-espresso-500/70"
                      }`}
                    >
                      {step.label}
                    </p>
                    <p
                      className={`text-xs mt-0.5 leading-relaxed ${
                        completed || current ? "text-espresso-700" : "text-espresso-500/60"
                      }`}
                    >
                      {step.subtitle}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Order Summary Card */}
        <section className="mt-4 rounded-3xl bg-white border border-cream-300 shadow-warm-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <UtensilsCrossed className="w-4 h-4 text-tomato-500" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-espresso-500">
              Your Order Summary
            </h2>
          </div>

          <dl className="space-y-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-espresso-500 font-medium">Sauce</dt>
              <dd className="font-semibold text-espresso-900 text-right">
                {order.sauce || "No Sauce"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-espresso-500 font-medium">Cheese</dt>
              <dd className="font-semibold text-espresso-900 text-right">
                {order.has_cheese ? "Melted Mozzarella" : "No Cheese"}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 pt-1 border-t border-cream-200">
              <dt className="text-espresso-500 font-medium shrink-0">Toppings</dt>
              <dd className="font-semibold text-espresso-900 text-right">
                {order.toppings && order.toppings.length > 0 ? (
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {order.toppings.map((topping) => (
                      <span
                        key={topping}
                        className="inline-block rounded-full bg-cream-100 border border-cream-300 px-2.5 py-0.5 text-xs font-semibold text-espresso-900"
                      >
                        {topping}
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-espresso-500 font-normal">Classic (No extra toppings)</span>
                )}
              </dd>
            </div>
          </dl>
        </section>

        {/* Subtle optional second-pizza action */}
        <div className="mt-6 text-center">
          {isDone ? (
            <button
              type="button"
              onClick={onStartNewOrder}
              className="inline-flex items-center justify-center rounded-2xl border border-cream-300 bg-white px-5 py-3 text-sm font-semibold text-espresso-700 hover:bg-cream-200/50 active:scale-[0.98] transition"
            >
              Order Another Pizza
            </button>
          ) : !confirmNewOrder ? (
            <button
              type="button"
              onClick={() => setConfirmNewOrder(true)}
              className="text-xs text-espresso-500 underline underline-offset-4 hover:text-espresso-700"
            >
              Ordering for someone else on this phone?
            </button>
          ) : (
            <div className="inline-flex items-center gap-3 rounded-2xl bg-white border border-cream-300 px-4 py-2 text-xs">
              <span className="text-espresso-700">Start a fresh order?</span>
              <button
                type="button"
                onClick={onStartNewOrder}
                className="font-bold text-tomato-600 hover:underline"
              >
                Yes
              </button>
              <button
                type="button"
                onClick={() => setConfirmNewOrder(false)}
                className="font-semibold text-espresso-500 hover:underline"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
