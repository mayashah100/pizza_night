"use client";

import React, { useState } from "react";
import {
  Check,
  Edit3,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { IngredientMiniIcon } from "@/components/PizzaSvg";
import { getSupabaseClient } from "@/lib/supabase";
import {
  slugifyIngredient,
  type MenuItem,
  type MenuItemCategory,
} from "@/lib/types";

interface MenuPrepDrawerProps {
  open: boolean;
  onClose: () => void;
  menuItems: MenuItem[];
  onMenuUpdated: () => Promise<void>;
}

const SWATCH_COLORS = [
  "#C83E2B", // Tomato Red
  "#DEC392", // Creamy Tahini
  "#4C8C3A", // Basil / Pesto Green
  "#F4C430", // Golden Corn / Pineapple
  "#8C6D53", // Mushroom Brown
  "#9B5DE5", // Red Onion Purple
  "#E67E22", // Roasted Pepper Orange
  "#2D2A32", // Black Olive Charcoal
];

export function MenuPrepDrawer({
  open,
  onClose,
  menuItems,
  onMenuUpdated,
}: MenuPrepDrawerProps) {
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState<MenuItemCategory>("topping");
  const [newColor, setNewColor] = useState(SWATCH_COLORS[2]);
  const [adding, setAdding] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState(SWATCH_COLORS[0]);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const sauces = menuItems.filter((item) => item.category === "sauce");
  const toppings = menuItems.filter((item) => item.category === "topping");

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || adding) return;

    const supabase = getSupabaseClient();
    if (!supabase) return;

    setAdding(true);
    setErrorMsg(null);

    const baseSlug = slugifyIngredient(trimmed);
    const existingSlugs = new Set(menuItems.map((m) => m.slug));
    let finalSlug = baseSlug;
    let suffix = 2;
    while (existingSlugs.has(finalSlug)) {
      finalSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const categoryItems = newCategory === "sauce" ? sauces : toppings;
    const maxSort = categoryItems.reduce(
      (max, item) => Math.max(max, item.sort_order),
      0
    );

    const { error } = await supabase.from("menu_items").insert({
      name: trimmed,
      slug: finalSlug,
      category: newCategory,
      color: newColor,
      is_available: true,
      sort_order: maxSort + 1,
    });

    if (error) {
      setErrorMsg(`Could not add "${trimmed}": ${error.message}`);
    } else {
      setNewName("");
      await onMenuUpdated();
    }

    setAdding(false);
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(item.id);
    setErrorMsg(null);

    const { error } = await supabase
      .from("menu_items")
      .update({ is_available: !item.is_available })
      .eq("id", item.id);

    if (error) {
      setErrorMsg(`Could not update "${item.name}".`);
    } else {
      await onMenuUpdated();
    }
    setBusyId(null);
  };

  const startEditing = (item: MenuItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditColor(item.color || SWATCH_COLORS[0]);
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (item: MenuItem) => {
    const trimmed = editName.trim();
    if (!trimmed) return;

    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(item.id);
    setErrorMsg(null);

    const { error } = await supabase
      .from("menu_items")
      .update({ name: trimmed, color: editColor })
      .eq("id", item.id);

    if (error) {
      setErrorMsg(`Could not save "${trimmed}".`);
    } else {
      setEditingId(null);
      await onMenuUpdated();
    }
    setBusyId(null);
  };

  const handleDelete = async (item: MenuItem) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    setBusyId(item.id);
    setErrorMsg(null);

    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", item.id);

    if (error) {
      setErrorMsg(`Could not delete "${item.name}".`);
    } else {
      setConfirmDeleteId(null);
      await onMenuUpdated();
    }
    setBusyId(null);
  };

  const renderSection = (title: string, items: MenuItem[]) => (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold text-espresso-900">
          {title}
        </h3>
        <span className="text-xs font-semibold text-espresso-500">
          {items.filter((i) => i.is_available).length} of {items.length} active
        </span>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-cream-300 bg-cream-50 p-4 text-xs text-espresso-500 text-center">
          No {title.toLowerCase()} yet — add one above!
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => {
            const isEditing = editingId === item.id;
            const isBusy = busyId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <li
                key={item.id}
                className={`rounded-2xl border p-3 transition ${
                  item.is_available
                    ? "border-cream-300 bg-white"
                    : "border-cream-200 bg-cream-100/70 opacity-70"
                }`}
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      maxLength={32}
                      className="w-full rounded-xl border border-cream-300 bg-cream-50 px-3 py-2 text-sm font-semibold text-espresso-900 focus:border-tomato-500 focus:outline-none"
                      autoFocus
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {SWATCH_COLORS.map((swatch) => (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => setEditColor(swatch)}
                            aria-label={`Select color ${swatch}`}
                            className={`w-6 h-6 rounded-full border-2 transition ${
                              editColor === swatch
                                ? "border-espresso-900 scale-110"
                                : "border-white shadow-sm"
                            }`}
                            style={{ backgroundColor: swatch }}
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-espresso-500 hover:bg-cream-200"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || !editName.trim()}
                          onClick={() => handleSaveEdit(item)}
                          className="inline-flex items-center gap-1 rounded-lg bg-basil-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-basil-700 disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <IngredientMiniIcon
                        slug={item.slug}
                        name={item.name}
                        category={item.category}
                        color={item.color}
                        className="w-7 h-7"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-bold truncate ${
                            item.is_available
                              ? "text-espresso-900"
                              : "text-espresso-500 line-through"
                          }`}
                        >
                          {item.name}
                        </p>
                        <p className="text-[11px] text-espresso-500">
                          {item.is_available ? "Shown to guests" : "Hidden"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isConfirmingDelete ? (
                        <div className="flex items-center gap-1 rounded-xl bg-tomato-50 border border-tomato-100 px-2 py-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(item)}
                            className="text-xs font-bold text-tomato-700 px-1.5 py-0.5 hover:underline"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs font-semibold text-espresso-500 px-1 py-0.5"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => startEditing(item)}
                            aria-label={`Edit ${item.name}`}
                            className="p-2 rounded-xl text-espresso-500 hover:bg-cream-200 hover:text-espresso-900 transition"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="p-2 rounded-xl text-espresso-500 hover:bg-tomato-50 hover:text-tomato-600 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}

                      {/* Availability toggle switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.is_available}
                        aria-label={`Toggle ${item.name} availability`}
                        disabled={isBusy}
                        onClick={() => handleToggleAvailable(item)}
                        className={`relative ml-1 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                          item.is_available ? "bg-basil-600" : "bg-cream-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                            item.is_available ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-espresso-900/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Menu Prep"
    >
      {/* Backdrop click target */}
      <button
        type="button"
        aria-label="Close Menu Prep"
        onClick={onClose}
        className="flex-1 cursor-default"
      />

      {/* Slide-over drawer panel */}
      <aside className="relative w-full max-w-md bg-cream-100 h-full shadow-2xl border-l border-cream-300 flex flex-col">
        {/* Drawer Header */}
        <header className="flex items-center justify-between px-5 py-4 bg-white border-b border-cream-300">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-tomato-50 text-tomato-600 flex items-center justify-center">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-espresso-900 leading-tight">
                Menu Prep
              </h2>
              <p className="text-xs text-espresso-500">
                Changes sync live to guests&apos; phones
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 rounded-xl text-espresso-700 hover:bg-cream-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable Drawer Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Add New Ingredient Form */}
          <form
            onSubmit={handleAddItem}
            className="rounded-3xl bg-white border border-cream-300 shadow-warm-sm p-4 space-y-3"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-espresso-500">
              Add Ingredient
            </p>

            {/* Category toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-cream-100 border border-cream-200">
              <button
                type="button"
                onClick={() => {
                  setNewCategory("topping");
                  setNewColor(SWATCH_COLORS[2]);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  newCategory === "topping"
                    ? "bg-white text-espresso-900 shadow-sm"
                    : "text-espresso-500 hover:text-espresso-900"
                }`}
              >
                Topping / Veg
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewCategory("sauce");
                  setNewColor(SWATCH_COLORS[0]);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  newCategory === "sauce"
                    ? "bg-white text-espresso-900 shadow-sm"
                    : "text-espresso-500 hover:text-espresso-900"
                }`}
              >
                Sauce
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={
                  newCategory === "sauce"
                    ? "e.g. Pesto, BBQ Sauce"
                    : "e.g. Red Onion, Pineapple"
                }
                maxLength={32}
                className="flex-1 rounded-xl border border-cream-300 bg-cream-50 px-3.5 py-2.5 text-sm font-semibold text-espresso-900 placeholder:text-espresso-500/50 focus:border-tomato-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={adding || !newName.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-tomato-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-tomato-600 active:scale-[0.98] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {adding ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Add</span>
              </button>
            </div>

            {/* Color swatch picker for SVG preview */}
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-[11px] font-medium text-espresso-500">
                Pizza preview color:
              </span>
              <div className="flex items-center gap-1.5">
                {SWATCH_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setNewColor(swatch)}
                    aria-label={`Pick color ${swatch}`}
                    className={`w-5 h-5 rounded-full border-2 transition ${
                      newColor === swatch
                        ? "border-espresso-900 scale-110"
                        : "border-white shadow-sm"
                    }`}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
            </div>
          </form>

          {errorMsg && (
            <div className="rounded-2xl bg-tomato-50 border border-tomato-100 px-4 py-2.5 text-xs font-semibold text-tomato-700">
              {errorMsg}
            </div>
          )}

          {/* Sauces List */}
          {renderSection("Sauces", sauces)}

          {/* Toppings List */}
          {renderSection("Toppings", toppings)}
        </div>
      </aside>
    </div>
  );
}
