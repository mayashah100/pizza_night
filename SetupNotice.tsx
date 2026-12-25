"use client";

import React from "react";
import { Flame, Wrench } from "lucide-react";

export function SetupNotice() {
  return (
    <main className="min-h-[100dvh] flex items-center justify-center p-6 bg-cream-100">
      <div className="w-full max-w-md bg-white rounded-3xl border border-cream-300 shadow-warm p-7 text-center">
        <div className="mx-auto mb-4 w-14 h-14 rounded-2xl bg-tomato-50 text-tomato-600 flex items-center justify-center">
          <Flame className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-espresso-900">
          Warming Up the Oven!
        </h1>
        <p className="mt-2 text-sm text-espresso-700 leading-relaxed">
          Supabase isn&apos;t connected yet. Add your project URL and anon key to{" "}
          <code className="px-1.5 py-0.5 rounded bg-cream-200 text-espresso-900 text-xs font-semibold">
            .env.local
          </code>{" "}
          (or your Vercel Environment Variables) and restart:
        </p>
        <div className="mt-4 rounded-2xl bg-cream-100 border border-cream-300 p-4 text-left font-mono text-xs text-espresso-900 space-y-1.5 overflow-x-auto">
          <div>NEXT_PUBLIC_SUPABASE_URL=...</div>
          <div>NEXT_PUBLIC_SUPABASE_ANON_KEY=...</div>
        </div>
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-espresso-500">
          <Wrench className="w-3.5 h-3.5" />
          <span>See README.md &amp; supabase/schema.sql for the 2-minute setup guide.</span>
        </div>
      </div>
    </main>
  );
}
