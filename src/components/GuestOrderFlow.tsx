"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChefHat,
  Flame,
  Loader2,
  Sparkles,
} from "lucide-react";
import { IngredientMiniIcon, PizzaSvg } from "@/components/PizzaSvg";
import { OrderStatusTracker } from "@/components/OrderStatusTracker";
import { SetupNotice } from "@/components/SetupNotice";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { unlockAudio } from "@/lib/sound";
import {
  STORAGE_ORDER_ID_KEY,
  type MenuItem,
  type Order,
  type ToppingRenderItem,
} from "@/lib/types";

type Step = 1 | 2 | 3 | 4;

export function GuestOrderFlow() {
  const [step, setStep] = useState<Step>(1);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [menuLoading, setMenuLoading] = useState(true);

  // Guest selections
  const [guestName, setGuestName] = useState("");
  const [selectedSauceSlug, setSelectedSauceSlug] = useState<string | null>(null);
  const [hasCheese, setHasCheese] = useState(true);
  const [selectedToppingSlugs, setSelectedToppingSlugs] = useState<string[]>([]);

  // Submission & active order state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  const hasInitializedDefaultSauce = useRef(false);

  const fetchMenuItems = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const { data, error } = await supabase
      .from("menu_items")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (!error && data) {
      const items = data as MenuItem[];
      setMenuItems(items);

      // Default to Tomato Sauce (or first available sauce) once on initial load
      if (!hasInitializedDefaultSauce.current) {
        const availableSauces = items.filter(
          (item) => item.category === "sauce" && item.is_available
        );
        if (availableSauces.length > 0) {
          const tomato = availableSauces.find((s) => s.slug === "tomato-sauce");
          setSelectedSauceSlug((tomato ?? availableSauces[0]).slug);
          hasInitializedDefaultSauce.current = true;
        }
      }
    }
    setMenuLoading(false);
  }, []);

  // Bootstrap: check localStorage for an existing order & load menu
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setBootstrapping(false);
      setMenuLoading(false);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    let cancelled = false;

    const init = async () => {
      await fetchMenuItems();

      try {
        const savedOrderId = window.localStorage.getItem(STORAGE_ORDER_ID_KEY);
        if (savedOrderId) {
          const { data, error } = await supabase
            .from("orders")
            .select("*")
            .eq("id", savedOrderId)
            .maybeSingle();

          if (!cancelled) {
            if (!error && data) {
              setActiveOrder(data as Order);
              setStep(4);
            } else {
              window.localStorage.removeItem(STORAGE_ORDER_ID_KEY);
            }
          }
        }
      } catch {
        // Ignore localStorage access errors in private browsing
      } finally {
        if (!cancelled) {
          setBootstrapping(false);
        }
      }
    };

    void init();

    // Live sync menu_items so Kitchen Menu Prep changes reflect immediately
    const channel = supabase
      .channel("guest-menu-items")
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

    return () => {
      cancelled = true;
      void supabase.removeChannel(channel);
    };
  }, [fetchMenuItems]);

  const availableSauces = useMemo(
    () => menuItems.filter((item) => item.category === "sauce" && item.is_available),
    [menuItems]
  );

  const availableToppings = useMemo(
    () => menuItems.filter((item) => item.category === "topping" && item.is_available),
    [menuItems]
  );

  // If the kitchen disables an ingredient while guest is building, keep selections valid
  useEffect(() => {
    if (menuLoading) return;

    if (
      selectedSauceSlug &&
      !availableSauces.some((sauce) => sauce.slug === selectedSauceSlug)
    ) {
      setSelectedSauceSlug(null);
    }

    setSelectedToppingSlugs((prev) => {
      const valid = prev.filter((slug) =>
        availableToppings.some((topping) => topping.slug === slug)
      );
      return valid.length === prev.length ? prev : valid;
    });
  }, [availableSauces, availableToppings, menuLoading, selectedSauceSlug]);

  const selectedSauceItem = useMemo(
    () => availableSauces.find((s) => s.slug === selectedSauceSlug) ?? null,
    [availableSauces, selectedSauceSlug]
  );

  const selectedToppingItems = useMemo(
    () =>
      availableToppings.filter((topping) =>
        selectedToppingSlugs.includes(topping.slug)
      ),
    [availableToppings, selectedToppingSlugs]
  );

  const toppingRenderItems: ToppingRenderItem[] = useMemo(
    () =>
      selectedToppingItems.map((item) => ({
        slug: item.slug,
        name: item.name,
        color: item.color,
      })),
    [selectedToppingItems]
  );

  const toggleSauce = (slug: string) => {
    setSelectedSauceSlug((prev) => (prev === slug ? null : slug));
  };

  const toggleTopping = (slug: string) => {
    setSelectedToppingSlugs((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]
    );
  };

  const handleSubmitOrder = async () => {
    if (submitting) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;

    unlockAudio();
    setSubmitting(true);
    setSubmitError(null);

    const payload = {
      guest_name: guestName.trim(),
      sauce: selectedSauceItem?.name ?? null,
      sauce_slug: selectedSauceItem?.slug ?? null,
      has_cheese: hasCheese,
      toppings: selectedToppingItems.map((t) => t.name),
      topping_slugs: selectedToppingItems.map((t) => t.slug),
      status: "pending" as const,
    };

    const { data, error } = await supabase
      .from("orders")
      .insert(payload)
      .select()
      .single();

    if (error || !data) {
      setSubmitting(false);
      setSubmitError(
        "Couldn't send your order to the kitchen just yet. Please tap Yes! again."
      );
      return;
    }

    const createdOrder = data as Order;
    try {
      window.localStorage.setItem(STORAGE_ORDER_ID_KEY, createdOrder.id);
    } catch {
      // Ignore storage failures
    }

    setActiveOrder(createdOrder);
    setSubmitting(false);
    setStep(4);
  };

  const handleStartNewOrder = () => {
    try {
      window.localStorage.removeItem(STORAGE_ORDER_ID_KEY);
    } catch {
      // Ignore storage failures
    }
    setActiveOrder(null);
    setGuestName("");
    setHasCheese(true);
    setSelectedToppingSlugs([]);
    const tomato = availableSauces.find((s) => s.slug === "tomato-sauce");
    setSelectedSauceSlug((tomato ?? availableSauces[0])?.slug ?? null);
    setSubmitError(null);
    setStep(1);
  };

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  if (bootstrapping) {
    return (
      <main className="min-h-[100dvh] flex flex-col items-center justify-center bg-cream-100 px-6 text-center">
        <PizzaSvg
          sauceSlug="tomato-sauce"
          sauceName="Tomato Sauce"
          hasCheese
          toppings={[
            { slug: "mushrooms", name: "Mushrooms" },
            { slug: "peppers", name: "Peppers" },
          ]}
          spinning
          sizeClassName="w-28 h-28"
        />
        <p className="mt-5 font-display text-lg font-bold text-espresso-900">
          Preheating the oven…
        </p>
      </main>
    );
  }

  // =========================================================================
  // STEP 4: LIVE ORDER STATUS
  // =========================================================================
  if (step === 4 && activeOrder) {
    return (
      <OrderStatusTracker
        initialOrder={activeOrder}
        menuItems={menuItems}
        onStartNewOrder={handleStartNewOrder}
      />
    );
  }

  // =========================================================================
  // STEP 1: NAME ENTRY
  // =========================================================================
  if (step === 1) {
    const canContinue = guestName.trim().length > 0;

    return (
      <main className="min-h-[100dvh] bg-cream-100 flex flex-col">
        <div className="mx-auto w-full max-w-md flex-1 flex flex-col justify-between px-6 pt-10">
          <div className="animate-fade-up">
            {/* Warm pizzeria emblem */}
            <div className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-tomato-50 border border-tomato-100 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-tomato-600">
                <Flame className="w-3.5 h-3.5" />
                Wood-Fired Home Kitchen
              </div>

              <div className="mt-6">
                <PizzaSvg
                  sauceSlug="tomato-sauce"
                  sauceName="Tomato Sauce"
                  hasCheese
                  toppings={[
                    { slug: "mushrooms", name: "Mushrooms" },
                    { slug: "black-olives", name: "Black Olives" },
                    { slug: "peppers", name: "Peppers" },
                  ]}
                  spinning
                  spinSpeed="slow"
                  sizeClassName="w-36 h-36"
                />
              </div>

              <h1 className="mt-6 font-display text-4xl font-extrabold tracking-tight text-espresso-900">
                Pizza Night
              </h1>
              <p className="mt-2 text-base text-espresso-700 max-w-xs leading-relaxed">
                Build your dream pizza and we&apos;ll bake it fresh in the oven!
              </p>
            </div>

            {/* Name Input Form */}
            <form
              id="name-entry-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (canContinue) setStep(2);
              }}
              className="mt-9"
            >
              <label
                htmlFor="guest-name-input"
                className="block text-sm font-bold text-espresso-900 mb-2"
              >
                What&apos;s your name?
              </label>
              <input
                id="guest-name-input"
                type="text"
                autoComplete="given-name"
                autoCapitalize="words"
                placeholder="e.g. Maya"
                maxLength={40}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full rounded-2xl border-2 border-cream-300 bg-white px-5 py-4 text-lg font-semibold text-espresso-900 placeholder:text-espresso-500/50 shadow-warm-sm focus:border-tomato-500 focus:outline-none focus:ring-4 focus:ring-tomato-100 transition"
              />
            </form>
          </div>
        </div>

        {/* Anchored Bottom Next Bar */}
        <div className="sticky bottom-0 z-20 bg-gradient-to-t from-cream-100 via-cream-100 to-cream-100/0 pt-6 px-6 safe-pb">
          <div className="mx-auto w-full max-w-md">
            <button
              type="submit"
              form="name-entry-form"
              disabled={!canContinue}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-tomato-500 px-6 py-4 text-lg font-bold text-white shadow-warm transition hover:bg-tomato-600 active:scale-[0.98] disabled:bg-cream-300 disabled:text-espresso-500/70 disabled:shadow-none disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // STEP 2: BUILD YOUR PIZZA
  // Top 1/3 sticky live spinning pizza + Bottom 2/3 scrollable controls
  // =========================================================================
  if (step === 2) {
    return (
      <main className="min-h-[100dvh] bg-cream-100 flex flex-col">
        {/* TOP 1/3: STICKY LIVE SPINNING PIZZA STAGE */}
        <header className="sticky top-0 z-30 h-[33dvh] min-h-[215px] max-h-[290px] w-full bg-cream-50/95 backdrop-blur-md border-b border-cream-300 shadow-warm-sm flex flex-col items-center justify-between px-4 py-3">
          {/* Compact header row */}
          <div className="w-full max-w-md flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-semibold text-espresso-700 hover:bg-cream-200 transition"
              aria-label="Go back to name entry"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Name</span>
            </button>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-cream-100 border border-cream-300 px-3 py-1 text-xs font-bold text-espresso-900">
              <ChefHat className="w-3.5 h-3.5 text-tomato-500" />
              {guestName.trim()}&apos;s Pizza
            </span>

            <span className="text-xs font-semibold text-espresso-500 pr-1">
              2 / 3
            </span>
          </div>

          {/* Live Spinning Pizza */}
          <div className="flex-1 flex items-center justify-center py-1">
            <PizzaSvg
              sauceSlug={selectedSauceItem?.slug ?? null}
              sauceName={selectedSauceItem?.name ?? null}
              sauceColor={selectedSauceItem?.color ?? null}
              hasCheese={hasCheese}
              toppings={toppingRenderItems}
              spinning
              sizeClassName="w-[156px] h-[156px] sm:w-[178px] sm:h-[178px]"
            />
          </div>
        </header>

        {/* BOTTOM 2/3: SCROLLABLE INGREDIENT CONTROLS */}
        <div className="flex-1 mx-auto w-full max-w-md px-5 pt-5 pb-28 space-y-6">
          {/* 1. SAUCES */}
          <section aria-labelledby="sauces-heading">
            <div className="flex items-baseline justify-between mb-2.5">
              <h2
                id="sauces-heading"
                className="font-display text-xl font-bold text-espresso-900"
              >
                Choose a Sauce
              </h2>
              <span className="text-xs font-medium text-espresso-500">
                Tap again to remove
              </span>
            </div>

            {menuLoading ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="h-16 rounded-2xl bg-cream-200 animate-pulse" />
                <div className="h-16 rounded-2xl bg-cream-200 animate-pulse" />
              </div>
            ) : availableSauces.length === 0 ? (
              <p className="text-sm text-espresso-500 bg-white rounded-2xl border border-cream-300 p-4">
                No sauces available right now.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {availableSauces.map((sauce) => {
                  const isSelected = selectedSauceSlug === sauce.slug;
                  return (
                    <button
                      key={sauce.id}
                      type="button"
                      onClick={() => toggleSauce(sauce.slug)}
                      aria-pressed={isSelected}
                      className={`relative flex items-center gap-3 rounded-2xl border-2 px-3.5 py-3.5 text-left transition active:scale-[0.98] ${
                        isSelected
                          ? "border-tomato-500 bg-tomato-50 shadow-warm-sm"
                          : "border-cream-300 bg-white hover:border-crust-300"
                      }`}
                    >
                      <IngredientMiniIcon
                        slug={sauce.slug}
                        name={sauce.name}
                        category="sauce"
                        color={sauce.color}
                        className="w-8 h-8"
                      />
                      <span className="font-semibold text-sm text-espresso-900 leading-tight pr-4">
                        {sauce.name}
                      </span>
                      {isSelected && (
                        <span className="absolute right-2.5 top-2.5 w-5 h-5 rounded-full bg-tomato-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. CHEESE TOGGLE */}
          <section aria-labelledby="cheese-heading">
            <h2
              id="cheese-heading"
              className="font-display text-xl font-bold text-espresso-900 mb-2.5"
            >
              Cheese
            </h2>
            <button
              type="button"
              role="switch"
              aria-checked={hasCheese}
              onClick={() => setHasCheese((prev) => !prev)}
              className={`w-full flex items-center justify-between rounded-2xl border-2 px-4 py-4 transition active:scale-[0.99] ${
                hasCheese
                  ? "border-crust-500 bg-crust-100/70 shadow-warm-sm"
                  : "border-cream-300 bg-white"
              }`}
            >
              <div className="flex items-center gap-3">
                {/* Cute melted cheese wedge SVG badge */}
                <svg viewBox="0 0 32 32" className="w-8 h-8 shrink-0" aria-hidden="true">
                  <path
                    d="M4 21 L26 9 C27.5 13 28 18 28 22 L4 22 Z"
                    fill="#FAD96B"
                    stroke="#C98A1B"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                  <circle cx="15" cy="18" r="2.2" fill="#E3A529" />
                  <circle cx="22" cy="17" r="1.6" fill="#E3A529" />
                </svg>
                <div className="text-left">
                  <p className="font-bold text-sm text-espresso-900">
                    Melted Mozzarella
                  </p>
                  <p className="text-xs text-espresso-500">
                    {hasCheese ? "Yes, pile on the cheese!" : "No cheese (dairy-free)"}
                  </p>
                </div>
              </div>

              {/* Tactile Toggle Pill */}
              <span
                className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                  hasCheese ? "bg-basil-600" : "bg-cream-300"
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                    hasCheese ? "translate-x-7" : "translate-x-1"
                  }`}
                />
              </span>
            </button>
          </section>

          {/* 3. VEGETABLES & TOPPINGS */}
          <section aria-labelledby="toppings-heading">
            <div className="flex items-baseline justify-between mb-2.5">
              <h2
                id="toppings-heading"
                className="font-display text-xl font-bold text-espresso-900"
              >
                Toppings
              </h2>
              <span className="text-xs font-semibold text-espresso-500">
                {selectedToppingSlugs.length === 0
                  ? "Pick as many as you like"
                  : `${selectedToppingSlugs.length} selected`}
              </span>
            </div>

            {menuLoading ? (
              <div className="grid grid-cols-2 gap-3">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-16 rounded-2xl bg-cream-200 animate-pulse" />
                ))}
              </div>
            ) : availableToppings.length === 0 ? (
              <p className="text-sm text-espresso-500 bg-white rounded-2xl border border-cream-300 p-4">
                No toppings available right now.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {availableToppings.map((topping) => {
                  const isChecked = selectedToppingSlugs.includes(topping.slug);
                  return (
                    <label
                      key={topping.id}
                      className={`relative flex items-center gap-3 rounded-2xl border-2 px-3.5 py-3.5 cursor-pointer select-none transition active:scale-[0.98] ${
                        isChecked
                          ? "border-basil-600 bg-basil-50 shadow-warm-sm"
                          : "border-cream-300 bg-white hover:border-crust-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleTopping(topping.slug)}
                        className="sr-only"
                      />
                      <IngredientMiniIcon
                        slug={topping.slug}
                        name={topping.name}
                        category="topping"
                        color={topping.color}
                        className="w-8 h-8"
                      />
                      <span className="font-semibold text-sm text-espresso-900 leading-tight pr-4">
                        {topping.name}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`absolute right-2.5 top-2.5 w-5 h-5 rounded-md border flex items-center justify-center transition ${
                          isChecked
                            ? "border-basil-600 bg-basil-600 text-white"
                            : "border-cream-300 bg-cream-50"
                        }`}
                      >
                        {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* ANCHORED BOTTOM NEXT BUTTON */}
        <div className="fixed bottom-0 inset-x-0 z-30 bg-gradient-to-t from-cream-100 via-cream-100 to-cream-100/0 pt-6 px-5 safe-pb pointer-events-none">
          <div className="mx-auto w-full max-w-md pointer-events-auto">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-tomato-500 px-6 py-4 text-lg font-bold text-white shadow-warm transition hover:bg-tomato-600 active:scale-[0.98]"
            >
              <span>Next</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </main>
    );
  }

  // =========================================================================
  // STEP 3: CONFIRMATION ("Ready?")
  // =========================================================================
  return (
    <main className="min-h-[100dvh] bg-cream-100 flex flex-col">
      <div className="mx-auto w-full max-w-md flex-1 flex flex-col items-center justify-between px-6 pt-8 pb-6 text-center">
        <div className="w-full animate-fade-up">
          <p className="text-xs font-bold uppercase tracking-wider text-tomato-600">
            {guestName.trim()}&apos;s Custom Pie
          </p>
          <h1 className="mt-1 font-display text-4xl sm:text-5xl font-extrabold text-espresso-900">
            Ready?
          </h1>

          {/* Significantly Larger Spinning Pizza Centerpiece */}
          <div className="my-6 flex justify-center">
            <PizzaSvg
              sauceSlug={selectedSauceItem?.slug ?? null}
              sauceName={selectedSauceItem?.name ?? null}
              sauceColor={selectedSauceItem?.color ?? null}
              hasCheese={hasCheese}
              toppings={toppingRenderItems}
              spinning
              sizeClassName="w-64 h-64 sm:w-72 sm:h-72"
            />
          </div>

          {/* Chosen Options Pill Summary */}
          <div className="rounded-2xl bg-white border border-cream-300 shadow-warm-sm px-4 py-3.5 text-left">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-tomato-50 border border-tomato-100 px-3 py-1 text-xs font-bold text-tomato-700">
                {selectedSauceItem ? selectedSauceItem.name : "No Sauce"}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold border ${
                  hasCheese
                    ? "bg-crust-100 border-crust-300 text-crust-700"
                    : "bg-cream-200 border-cream-300 text-espresso-700"
                }`}
              >
                {hasCheese ? "Cheese" : "No Cheese"}
              </span>
              {selectedToppingItems.length > 0 ? (
                selectedToppingItems.map((topping) => (
                  <span
                    key={topping.id}
                    className="inline-flex items-center rounded-full bg-basil-50 border border-basil-100 px-3 py-1 text-xs font-bold text-basil-700"
                  >
                    {topping.name}
                  </span>
                ))
              ) : (
                <span className="inline-flex items-center rounded-full bg-cream-100 border border-cream-300 px-3 py-1 text-xs font-medium text-espresso-500">
                  No extra toppings
                </span>
              )}
            </div>
          </div>

          {/* Subtle Lock-In Warning Note */}
          <p className="mt-4 text-xs italic text-espresso-500">
            You won&apos;t be able to change it once you&apos;ve submitted this!
          </p>

          {submitError && (
            <p className="mt-3 rounded-xl bg-tomato-50 border border-tomato-100 px-3.5 py-2 text-xs font-semibold text-tomato-700">
              {submitError}
            </p>
          )}
        </div>

        {/* Large Prominent Yes! Button + Small Go Back Link */}
        <div className="w-full pt-6 safe-pb space-y-3">
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmitOrder}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-tomato-500 px-6 py-4 text-xl font-display font-bold text-white shadow-warm transition hover:bg-tomato-600 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Sending to Kitchen…</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                <span>Yes!</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => setStep(2)}
            className="inline-flex items-center justify-center gap-1 py-1.5 text-sm font-semibold text-espresso-500 hover:text-espresso-900 underline underline-offset-4 transition disabled:opacity-40"
          >
            Go back
          </button>
        </div>
      </div>
    </main>
  );
}
