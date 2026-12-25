"use client";

import React, { useId } from "react";
import type { ToppingRenderItem } from "@/lib/types";

interface PizzaSvgProps {
  sauceSlug: string | null;
  sauceName?: string | null;
  sauceColor?: string | null;
  hasCheese: boolean;
  toppings: ToppingRenderItem[];
  spinning?: boolean;
  spinSpeed?: "normal" | "slow";
  sizeClassName?: string;
  glowMode?: "none" | "oven" | "done";
}

interface Spot {
  x: number;
  y: number;
  r: number;
  scale?: number;
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~137.508° (Vogel's spiral)

interface GoldenSpiralOptions {
  count: number;
  maxRadius?: number;
  angleOffsetDeg?: number;
  radialPhase?: number;
  rotationSeed?: number;
  scaleVariance?: boolean;
}

/**
 * Generates evenly area-distributed topping positions across the entire pizza
 * (center, middle, and outer zones) using a golden-angle phyllotaxis spiral.
 * Staggering angleOffsetDeg and radialPhase per topping prevents clustering
 * and reduces overlap when multiple toppings are selected together.
 */
function buildGoldenSpiralSpots({
  count,
  maxRadius = 91,
  angleOffsetDeg = 0,
  radialPhase = 0.5,
  rotationSeed = 0,
  scaleVariance = true,
}: GoldenSpiralOptions): Spot[] {
  const angleOffset = (angleOffsetDeg * Math.PI) / 180;
  const spots: Spot[] = [];

  for (let i = 0; i < count; i++) {
    const t = (i + radialPhase) / count;
    const radius = maxRadius * Math.sqrt(t);
    const angle = angleOffset + i * GOLDEN_ANGLE;
    const x = Math.round(150 + Math.cos(angle) * radius);
    const y = Math.round(150 + Math.sin(angle) * radius);
    const r =
      Math.round(((angle * 180) / Math.PI + rotationSeed + i * 37) % 360) - 180;
    const scale = scaleVariance
      ? Number((0.92 + ((i * 7 + rotationSeed) % 5) * 0.032).toFixed(2))
      : 1;
    spots.push({ x, y, r, scale });
  }

  return spots;
}

const MUSHROOM_SPOTS: Spot[] = buildGoldenSpiralSpots({
  count: 10,
  maxRadius: 90,
  angleOffsetDeg: 12,
  radialPhase: 0.42,
  rotationSeed: 18,
});

const SWEETCORN_SPOTS: Spot[] = buildGoldenSpiralSpots({
  count: 13,
  maxRadius: 93,
  angleOffsetDeg: 72,
  radialPhase: 0.56,
  rotationSeed: 45,
  scaleVariance: false,
});

const PEPPER_SPOTS: Spot[] = buildGoldenSpiralSpots({
  count: 10,
  maxRadius: 90,
  angleOffsetDeg: 132,
  radialPhase: 0.36,
  rotationSeed: 90,
});

const BLACK_OLIVE_SPOTS: Spot[] = buildGoldenSpiralSpots({
  count: 10,
  maxRadius: 92,
  angleOffsetDeg: 192,
  radialPhase: 0.62,
  rotationSeed: 0,
  scaleVariance: false,
});

const GREEN_OLIVE_SPOTS: Spot[] = buildGoldenSpiralSpots({
  count: 10,
  maxRadius: 91,
  angleOffsetDeg: 252,
  radialPhase: 0.48,
  rotationSeed: 30,
  scaleVariance: false,
});

const JALAPENO_SPOTS: Spot[] = buildGoldenSpiralSpots({
  count: 10,
  maxRadius: 90,
  angleOffsetDeg: 312,
  radialPhase: 0.54,
  rotationSeed: 64,
  scaleVariance: false,
});

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function resolveKnownTopping(slug: string, name: string):
  | "mushrooms"
  | "sweetcorn"
  | "peppers"
  | "black-olives"
  | "green-olives"
  | "jalapenos"
  | "custom" {
  const key = `${slug} ${name}`.toLowerCase();
  if (key.includes("mushroom")) return "mushrooms";
  if (key.includes("sweetcorn") || key.includes("corn")) return "sweetcorn";
  if (key.includes("jalapen") || key.includes("jalapeñ")) return "jalapenos";
  if (key.includes("black-olive") || key.includes("black olive")) return "black-olives";
  if (key.includes("green-olive") || key.includes("green olive")) return "green-olives";
  if (key.includes("pepper") || key.includes("capsicum")) return "peppers";
  return "custom";
}

function resolveSauceKind(slug: string | null, name?: string | null):
  | "none"
  | "tomato"
  | "tahini"
  | "custom" {
  if (!slug && !name) return "none";
  const key = `${slug ?? ""} ${name ?? ""}`.toLowerCase();
  if (key.includes("tomato") || key.includes("marinara") || key.includes("pomodoro")) {
    return "tomato";
  }
  if (key.includes("tahini") || key.includes("sesame")) {
    return "tahini";
  }
  return "custom";
}

function buildCustomSpots(seedKey: string): Spot[] {
  const hash = hashString(seedKey);
  return buildGoldenSpiralSpots({
    count: 10,
    maxRadius: 90,
    angleOffsetDeg: hash % 360,
    radialPhase: 0.35 + ((hash >> 4) % 30) / 100,
    rotationSeed: (hash >> 8) % 180,
  });
}

const FALLBACK_TOPPING_COLORS = [
  "#5D9B52",
  "#D96B43",
  "#9B5DE5",
  "#E9A825",
  "#3B8EA5",
  "#C84B6E",
];

function getFallbackColor(seedKey: string, explicitColor?: string): string {
  if (explicitColor && /^#[0-9a-fA-F]{3,8}$/.test(explicitColor)) {
    return explicitColor;
  }
  return FALLBACK_TOPPING_COLORS[hashString(seedKey) % FALLBACK_TOPPING_COLORS.length];
}

export function PizzaSvg({
  sauceSlug,
  sauceName,
  sauceColor,
  hasCheese,
  toppings,
  spinning = true,
  spinSpeed = "normal",
  sizeClassName = "w-48 h-48",
  glowMode = "none",
}: PizzaSvgProps) {
  const uid = useId().replace(/:/g, "");
  const sauceKind = resolveSauceKind(sauceSlug, sauceName);

  const glowClass =
    glowMode === "oven"
      ? "animate-oven-glow"
      : glowMode === "done"
        ? "animate-done-pulse"
        : "";

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full select-none ${sizeClassName} ${glowClass}`}
      aria-label="Custom pizza preview"
    >
      {/* Subtle static drop shadow under the spinning pie */}
      <div
        className="pointer-events-none absolute inset-[6%] rounded-full"
        style={{
          boxShadow: "0 14px 28px -6px rgba(84, 46, 20, 0.28)",
        }}
      />

      <svg
        viewBox="0 0 300 300"
        className={`relative z-10 w-full h-full overflow-visible ${
          spinning
            ? spinSpeed === "slow"
              ? "animate-pizza-spin-slow"
              : "animate-pizza-spin"
            : ""
        }`}
        role="img"
        aria-label="Spinning pizza illustration"
      >
        <defs>
          <radialGradient id={`crust-${uid}`} cx="45%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#F5C97B" />
            <stop offset="74%" stopColor="#E6A54D" />
            <stop offset="92%" stopColor="#CC7E2B" />
            <stop offset="100%" stopColor="#B0621B" />
          </radialGradient>

          <radialGradient id={`dough-${uid}`} cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor="#FAF0D7" />
            <stop offset="85%" stopColor="#F1DBA9" />
            <stop offset="100%" stopColor="#DFB873" />
          </radialGradient>

          <radialGradient id={`tomato-${uid}`} cx="44%" cy="42%" r="56%">
            <stop offset="0%" stopColor="#DE4F32" />
            <stop offset="72%" stopColor="#C93A20" />
            <stop offset="100%" stopColor="#A62B14" />
          </radialGradient>

          <radialGradient id={`tahini-${uid}`} cx="45%" cy="45%" r="56%">
            <stop offset="0%" stopColor="#F0DEC0" />
            <stop offset="70%" stopColor="#E2C79A" />
            <stop offset="100%" stopColor="#CCA770" />
          </radialGradient>

          <radialGradient id={`cheese-${uid}`} cx="45%" cy="42%" r="58%">
            <stop offset="0%" stopColor="#FFF0A8" />
            <stop offset="68%" stopColor="#F9D15C" />
            <stop offset="100%" stopColor="#E6AE35" />
          </radialGradient>
        </defs>

        {/* 1. HAND-TOSSED CRUST */}
        <g>
          <circle cx="150" cy="150" r="140" fill={`url(#crust-${uid})`} />
          {/* Inner crust bevel */}
          <circle
            cx="150"
            cy="150"
            r="122"
            fill="none"
            stroke="#C97C29"
            strokeOpacity="0.32"
            strokeWidth="4"
          />
          {/* Wood-fired crust blisters & leopard spots */}
          <g fill="#8F4B14" opacity="0.34">
            <ellipse cx="150" cy="18" rx="10" ry="4.5" transform="rotate(-6 150 18)" />
            <ellipse cx="238" cy="56" rx="9" ry="4" transform="rotate(38 238 56)" />
            <ellipse cx="280" cy="146" rx="8" ry="4" transform="rotate(86 280 146)" />
            <ellipse cx="242" cy="240" rx="11" ry="4.5" transform="rotate(132 242 240)" />
            <ellipse cx="152" cy="281" rx="9" ry="4" transform="rotate(176 152 281)" />
            <ellipse cx="62" cy="244" rx="10" ry="4" transform="rotate(-138 62 244)" />
            <ellipse cx="20" cy="154" rx="8.5" ry="4" transform="rotate(-92 20 154)" />
            <ellipse cx="58" cy="60" rx="9.5" ry="4.2" transform="rotate(-46 58 60)" />
          </g>
          <g fill="#FCE0A6" opacity="0.45">
            <ellipse cx="195" cy="27" rx="12" ry="3.5" transform="rotate(18 195 27)" />
            <ellipse cx="272" cy="100" rx="11" ry="3.5" transform="rotate(66 272 100)" />
            <ellipse cx="102" cy="272" rx="12" ry="3.5" transform="rotate(-160 102 272)" />
            <ellipse cx="32" cy="102" rx="10" ry="3.2" transform="rotate(-64 32 102)" />
          </g>

          {/* Baked dough interior */}
          <circle cx="150" cy="150" r="115" fill={`url(#dough-${uid})`} />
        </g>

        {/* 2. SAUCE LAYER */}
        {sauceKind === "tomato" && (
          <g key={`sauce-${sauceSlug ?? "tomato"}`} className="animate-layer-pop">
            <circle cx="150" cy="150" r="110" fill={`url(#tomato-${uid})`} />
            {/* Organic ladle swirl highlights */}
            <path
              d="M150 62 C198 62 238 102 238 150 C238 198 198 236 150 236 C104 236 68 198 68 152 C68 112 100 84 140 84 C174 84 202 110 202 146 C202 178 176 202 146 202 C122 202 104 182 104 156 C104 134 122 118 144 118"
              fill="none"
              stroke="#EC6B4B"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.34"
            />
            {/* Tiny oregano herb flecks */}
            <g fill="#4F6B2F" opacity="0.55">
              <circle cx="105" cy="96" r="1.7" />
              <circle cx="195" cy="92" r="1.6" />
              <circle cx="218" cy="156" r="1.8" />
              <circle cx="176" cy="212" r="1.6" />
              <circle cx="96" cy="194" r="1.7" />
              <circle cx="84" cy="138" r="1.5" />
              <circle cx="148" cy="138" r="1.6" />
              <circle cx="164" cy="176" r="1.5" />
            </g>
          </g>
        )}

        {sauceKind === "tahini" && (
          <g key={`sauce-${sauceSlug ?? "tahini"}`} className="animate-layer-pop">
            <circle cx="150" cy="150" r="110" fill={`url(#tahini-${uid})`} />
            {/* Creamy tahini drizzle spiral */}
            <path
              d="M150 64 C200 64 236 102 236 150 C236 196 196 234 150 234 C104 234 68 196 68 150 C68 110 100 84 142 84 C178 84 204 112 204 148 C204 178 178 202 148 202 C122 202 104 182 104 154 C104 132 122 118 146 118"
              fill="none"
              stroke="#FFF7E6"
              strokeWidth="5"
              strokeLinecap="round"
              opacity="0.62"
            />
            {/* Delicate roasted sesame seeds */}
            <g fill="#B38950" opacity="0.55">
              <ellipse cx="114" cy="92" rx="2.4" ry="1.2" transform="rotate(20 114 92)" />
              <ellipse cx="188" cy="88" rx="2.4" ry="1.2" transform="rotate(-35 188 88)" />
              <ellipse cx="222" cy="144" rx="2.4" ry="1.2" transform="rotate(60 222 144)" />
              <ellipse cx="196" cy="208" rx="2.4" ry="1.2" transform="rotate(-15 196 208)" />
              <ellipse cx="118" cy="214" rx="2.4" ry="1.2" transform="rotate(42 118 214)" />
              <ellipse cx="82" cy="162" rx="2.4" ry="1.2" transform="rotate(-55 82 162)" />
              <ellipse cx="144" cy="146" rx="2.4" ry="1.2" transform="rotate(10 144 146)" />
            </g>
          </g>
        )}

        {sauceKind === "custom" && (
          <g key={`sauce-${sauceSlug ?? "custom"}`} className="animate-layer-pop">
            <circle
              cx="150"
              cy="150"
              r="110"
              fill={getFallbackColor(sauceSlug ?? sauceName ?? "sauce", sauceColor ?? undefined)}
            />
            <circle cx="150" cy="150" r="110" fill="#FFFFFF" opacity="0.08" />
            <path
              d="M150 66 C198 66 234 102 234 150 C234 196 196 234 150 234 C104 234 68 196 68 150 C68 112 100 86 142 86 C176 86 202 112 202 146 C202 176 176 200 148 200"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4.5"
              strokeLinecap="round"
              opacity="0.28"
            />
          </g>
        )}

        {/* 3. MELTED CHEDDAR CHEESE LAYER */}
        <g
          className="transition-all duration-300 ease-out"
          style={{
            opacity: hasCheese ? 1 : 0,
            transform: hasCheese ? "scale(1)" : "scale(0.88)",
            transformOrigin: "150px 150px",
          }}
        >
          {/* Scalloped melted cheddar base so sauce peeks gently around the edges */}
          <path
            d="M150 48
               C171 48 186 58 202 65
               C218 72 235 84 242 103
               C249 122 254 136 252 155
               C250 174 242 192 231 208
               C220 224 202 237 183 244
               C164 251 144 253 125 247
               C106 241 88 232 74 216
               C60 200 50 180 48 159
               C46 138 52 116 64 98
               C76 80 92 66 111 58
               C128 51 135 48 150 48 Z"
            fill={`url(#cheese-${uid})`}
            opacity="0.94"
          />
          {/* Creamy cheddar puddles */}
          <g fill="#FFF7C8" opacity="0.72">
            <ellipse cx="116" cy="108" rx="22" ry="16" transform="rotate(-18 116 108)" />
            <ellipse cx="186" cy="112" rx="20" ry="15" transform="rotate(24 186 112)" />
            <ellipse cx="198" cy="176" rx="22" ry="16" transform="rotate(-22 198 176)" />
            <ellipse cx="122" cy="194" rx="24" ry="15" transform="rotate(14 122 194)" />
            <ellipse cx="152" cy="150" rx="26" ry="20" transform="rotate(8 152 150)" />
            <ellipse cx="92" cy="152" rx="16" ry="12" transform="rotate(-10 92 152)" />
          </g>
          {/* Lightly browned baked cheese bubbles */}
          <g fill="#E5A847" opacity="0.46">
            <circle cx="132" cy="84" r="5" />
            <circle cx="212" cy="136" r="4.5" />
            <circle cx="174" cy="218" r="5.5" />
            <circle cx="96" cy="184" r="4.5" />
            <circle cx="164" cy="128" r="3.8" />
            <circle cx="126" cy="166" r="4.2" />
            <circle cx="188" cy="166" r="3.5" />
          </g>
        </g>

        {/* 4. TOPPING LAYERS */}
        {toppings.map((item) => {
          const kind = resolveKnownTopping(item.slug, item.name);

          if (kind === "mushrooms") {
            return (
              <g key={`topping-${item.slug}`} className="animate-topping-pop">
                {MUSHROOM_SPOTS.map((spot, idx) => (
                  <g
                    key={idx}
                    transform={`translate(${spot.x} ${spot.y}) rotate(${spot.r}) scale(${spot.scale ?? 1})`}
                  >
                    {/* Stem */}
                    <path
                      d="M-5 2 L-4 13 C-4 15 4 15 4 13 L5 2 Z"
                      fill="#EAE0D2"
                      stroke="#7D624C"
                      strokeWidth="1.4"
                    />
                    {/* Gills underside */}
                    <ellipse cx="0" cy="2.5" rx="12" ry="4" fill="#9E7E63" />
                    {/* Mushroom cap */}
                    <path
                      d="M-14 2 C-15 -10 -7 -14 0 -14 C7 -14 15 -10 14 2 C9 0 -9 0 -14 2 Z"
                      fill="#C6A88A"
                      stroke="#7D624C"
                      strokeWidth="1.5"
                    />
                    {/* Cap highlight */}
                    <path
                      d="M-7 -9 C-3 -11 3 -11 7 -8"
                      fill="none"
                      stroke="#EFE3D3"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
              </g>
            );
          }

          if (kind === "sweetcorn") {
            return (
              <g key={`topping-${item.slug}`} className="animate-topping-pop">
                {SWEETCORN_SPOTS.map((spot, idx) => (
                  <g
                    key={idx}
                    transform={`translate(${spot.x} ${spot.y}) rotate(${spot.r})`}
                  >
                    <ellipse
                      cx="-4"
                      cy="-2"
                      rx="5.2"
                      ry="4.3"
                      fill="#F9C929"
                      stroke="#C99210"
                      strokeWidth="1"
                    />
                    <circle cx="-5.3" cy="-3.2" r="1.2" fill="#FFF7C2" />

                    <ellipse
                      cx="4.5"
                      cy="1"
                      rx="5"
                      ry="4.2"
                      fill="#F4BA19"
                      stroke="#C99210"
                      strokeWidth="1"
                    />
                    <circle cx="3.2" cy="-0.2" r="1.1" fill="#FFF7C2" />

                    {idx % 2 === 0 && (
                      <>
                        <ellipse
                          cx="-1"
                          cy="5.8"
                          rx="4.8"
                          ry="4"
                          fill="#FBD341"
                          stroke="#C99210"
                          strokeWidth="1"
                        />
                        <circle cx="-2.2" cy="4.7" r="1" fill="#FFF7C2" />
                      </>
                    )}
                  </g>
                ))}
              </g>
            );
          }

          if (kind === "peppers") {
            return (
              <g key={`topping-${item.slug}`} className="animate-topping-pop">
                {PEPPER_SPOTS.map((spot, idx) => {
                  const isYellow = idx % 3 === 1;
                  const strokeMain = isYellow ? "#F0A517" : "#D9381E";
                  const strokeHi = isYellow ? "#FFE380" : "#FF876B";
                  return (
                    <g
                      key={idx}
                      transform={`translate(${spot.x} ${spot.y}) rotate(${spot.r}) scale(${spot.scale ?? 1})`}
                    >
                      <path
                        d="M-14 -4 C-6 -12 8 -12 15 -2"
                        fill="none"
                        stroke={strokeMain}
                        strokeWidth="6.5"
                        strokeLinecap="round"
                      />
                      <path
                        d="M-12 -5 C-5 -11 7 -11 13 -3"
                        fill="none"
                        stroke={strokeHi}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        opacity="0.7"
                      />
                    </g>
                  );
                })}
              </g>
            );
          }

          if (kind === "black-olives") {
            return (
              <g key={`topping-${item.slug}`} className="animate-topping-pop">
                {BLACK_OLIVE_SPOTS.map((spot, idx) => (
                  <g key={idx} transform={`translate(${spot.x} ${spot.y})`}>
                    <circle
                      cx="0"
                      cy="0"
                      r="9.2"
                      fill="none"
                      stroke="#2B2830"
                      strokeWidth="5"
                    />
                    <path
                      d="M-5 -6 A8 8 0 0 1 4 -6.5"
                      fill="none"
                      stroke="#686372"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
              </g>
            );
          }

          if (kind === "green-olives") {
            return (
              <g key={`topping-${item.slug}`} className="animate-topping-pop">
                {GREEN_OLIVE_SPOTS.map((spot, idx) => (
                  <g
                    key={idx}
                    transform={`translate(${spot.x} ${spot.y}) rotate(${spot.r})`}
                  >
                    <circle
                      cx="0"
                      cy="0"
                      r="9.4"
                      fill="#7D9E38"
                      stroke="#557021"
                      strokeWidth="1.4"
                    />
                    <circle cx="0" cy="0" r="3.6" fill="#D94528" />
                    <path
                      d="M-5 -5 A7 7 0 0 1 3 -6"
                      fill="none"
                      stroke="#B9D972"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </g>
                ))}
              </g>
            );
          }

          if (kind === "jalapenos") {
            return (
              <g key={`topping-${item.slug}`} className="animate-topping-pop">
                {JALAPENO_SPOTS.map((spot, idx) => (
                  <g
                    key={idx}
                    transform={`translate(${spot.x} ${spot.y}) rotate(${spot.r})`}
                  >
                    <ellipse
                      cx="0"
                      cy="0"
                      rx="11"
                      ry="9.5"
                      fill="#2B8A4E"
                      stroke="#1B5E33"
                      strokeWidth="1.6"
                    />
                    <ellipse cx="0" cy="0" rx="6.6" ry="5.5" fill="#9BD88B" />
                    {/* Ribs & tiny seeds */}
                    <path
                      d="M0 -5 L0 5 M-5 0 L5 0"
                      stroke="#E9F7D4"
                      strokeWidth="1.2"
                      opacity="0.85"
                    />
                    <circle cx="-2.4" cy="-2" r="1.2" fill="#FFF7D1" />
                    <circle cx="2.5" cy="-1.6" r="1.2" fill="#FFF7D1" />
                    <circle cx="-1.8" cy="2.3" r="1.2" fill="#FFF7D1" />
                    <circle cx="2.2" cy="2.2" r="1.2" fill="#FFF7D1" />
                  </g>
                ))}
              </g>
            );
          }

          // Graceful fallback SVG layer for any custom topping added in /kitchen Menu Prep!
          const customSpots = buildCustomSpots(item.slug || item.name);
          const fillColor = getFallbackColor(item.slug || item.name, item.color);
          const shapeVariant = hashString(item.slug || item.name) % 3;

          return (
            <g key={`topping-${item.slug}`} className="animate-topping-pop">
              {customSpots.map((spot, idx) => (
                <g
                  key={idx}
                  transform={`translate(${spot.x} ${spot.y}) rotate(${spot.r}) scale(${spot.scale ?? 1})`}
                >
                  {shapeVariant === 0 && (
                    /* Organic diced culinary cube/chunk */
                    <>
                      <rect
                        x="-7"
                        y="-6"
                        width="14"
                        height="12"
                        rx="4"
                        fill={fillColor}
                        stroke="#2B1D16"
                        strokeOpacity="0.28"
                        strokeWidth="1.3"
                      />
                      <path
                        d="M-4 -3 L3 -3"
                        stroke="#FFFFFF"
                        strokeOpacity="0.5"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </>
                  )}
                  {shapeVariant === 1 && (
                    /* Herb / leaf medallion */
                    <>
                      <path
                        d="M-10 1 C-7 -8 5 -9 10 0 C5 8 -6 9 -10 1 Z"
                        fill={fillColor}
                        stroke="#2B1D16"
                        strokeOpacity="0.28"
                        strokeWidth="1.3"
                      />
                      <path
                        d="M-6 0.5 L6 0"
                        stroke="#FFFFFF"
                        strokeOpacity="0.45"
                        strokeWidth="1.3"
                        strokeLinecap="round"
                      />
                    </>
                  )}
                  {shapeVariant === 2 && (
                    /* Sliced round garnish */
                    <>
                      <circle
                        cx="0"
                        cy="0"
                        r="8"
                        fill={fillColor}
                        stroke="#2B1D16"
                        strokeOpacity="0.28"
                        strokeWidth="1.3"
                      />
                      <circle cx="0" cy="0" r="4.2" fill="#FFFFFF" fillOpacity="0.32" />
                    </>
                  )}
                </g>
              ))}
            </g>
          );
        })}

        {/* Subtle warm oven highlight across top-left of the pizza */}
        <circle
          cx="150"
          cy="150"
          r="138"
          fill="none"
          stroke="#FFF5E1"
          strokeOpacity="0.18"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}

interface IngredientMiniIconProps {
  slug: string;
  name: string;
  category: "sauce" | "topping";
  color?: string;
  className?: string;
}

/**
 * Compact 28x28 vector badge for menu controls and Kitchen Menu Prep,
 * matching the exact visual language of PizzaSvg (with custom fallback).
 */
export function IngredientMiniIcon({
  slug,
  name,
  category,
  color,
  className = "w-7 h-7",
}: IngredientMiniIconProps) {
  if (category === "sauce") {
    const sauceKind = resolveSauceKind(slug, name);
    const fill =
      sauceKind === "tomato"
        ? "#D44327"
        : sauceKind === "tahini"
          ? "#E3C798"
          : getFallbackColor(slug || name, color);

    return (
      <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
        <circle cx="16" cy="16" r="13" fill={fill} stroke="#2B1D16" strokeOpacity="0.12" strokeWidth="1.5" />
        <path
          d="M10 15 C11 10 21 10 21 16 C21 21 12 22 12 17"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.5"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const kind = resolveKnownTopping(slug, name);

  return (
    <svg viewBox="0 0 32 32" className={`${className} shrink-0`} aria-hidden="true">
      {kind === "mushrooms" && (
        <g transform="translate(16 16)">
          <path d="M-4 1 L-3.5 10 C-3.5 12 3.5 12 3.5 10 L4 1 Z" fill="#EAE0D2" stroke="#7D624C" strokeWidth="1.4" />
          <ellipse cx="0" cy="1.5" rx="9.5" ry="3.2" fill="#9E7E63" />
          <path d="M-11 1 C-12 -9 -5 -12 0 -12 C5 -12 12 -9 11 1 Z" fill="#C6A88A" stroke="#7D624C" strokeWidth="1.5" />
        </g>
      )}
      {kind === "sweetcorn" && (
        <g transform="translate(16 16)">
          <ellipse cx="-4.5" cy="-3.5" rx="5.2" ry="4.5" fill="#F9C929" stroke="#C99210" strokeWidth="1.2" />
          <ellipse cx="5" cy="-1.5" rx="5" ry="4.4" fill="#F4BA19" stroke="#C99210" strokeWidth="1.2" />
          <ellipse cx="0" cy="5.5" rx="5.2" ry="4.4" fill="#FBD341" stroke="#C99210" strokeWidth="1.2" />
        </g>
      )}
      {kind === "peppers" && (
        <g transform="translate(16 17)">
          <path d="M-11 2 C-5 -8 6 -8 11 2" fill="none" stroke="#D9381E" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M-8 6 C-3 0 4 0 8 6" fill="none" stroke="#F0A517" strokeWidth="4.2" strokeLinecap="round" />
        </g>
      )}
      {kind === "black-olives" && (
        <g transform="translate(16 16)">
          <circle cx="0" cy="0" r="8.5" fill="none" stroke="#2B2830" strokeWidth="5" />
          <path d="M-4.5 -5.5 A7 7 0 0 1 3.5 -6" fill="none" stroke="#7A7585" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {kind === "green-olives" && (
        <g transform="translate(16 16)">
          <circle cx="0" cy="0" r="10" fill="#7D9E38" stroke="#557021" strokeWidth="1.5" />
          <circle cx="0" cy="0" r="3.8" fill="#D94528" />
        </g>
      )}
      {kind === "jalapenos" && (
        <g transform="translate(16 16)">
          <ellipse cx="0" cy="0" rx="11" ry="9.5" fill="#2B8A4E" stroke="#1B5E33" strokeWidth="1.5" />
          <ellipse cx="0" cy="0" rx="6.4" ry="5.2" fill="#9BD88B" />
          <circle cx="-2.2" cy="-1.5" r="1.3" fill="#FFF7D1" />
          <circle cx="2.2" cy="1.8" r="1.3" fill="#FFF7D1" />
        </g>
      )}
      {kind === "custom" && (
        <g transform="translate(16 16)">
          <rect
            x="-9"
            y="-8"
            width="18"
            height="16"
            rx="6"
            fill={getFallbackColor(slug || name, color)}
            stroke="#2B1D16"
            strokeOpacity="0.2"
            strokeWidth="1.4"
          />
          <circle cx="-2" cy="-2" r="2.2" fill="#FFFFFF" fillOpacity="0.45" />
        </g>
      )}
    </svg>
  );
}
