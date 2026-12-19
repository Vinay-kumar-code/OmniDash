import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import db from "@/lib/db";
import OpenAI from "openai";
import { getOpenRouterConfig } from "@/lib/settings";
import { extractCleanJson } from "@/lib/agents/researchSwarm";
import {
  generateDeterministicDashboard,
  sanitizeDashboardHtml,
  DashboardInputData,
} from "@/lib/dashboardTemplate";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

interface ResearchRow {
  id: number;
  topic_id: number;
  research_json: string;
}

interface TopicRow {
  id: number;
  slug: string;
  display_name: string;
}

interface ExistingDashboardRow {
  id: number;
}

/**
 * Computes a bright, legible accent shade from a hex color for dark-mode text usage
 * so --color-primary-dark never becomes unreadable dark-on-dark in .dark theme.
 */
function lightenHexForDarkMode(hex: string, fallback = "#34d399"): string {
  const match = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!match) return fallback;
  const num = parseInt(match[1], 16);
  const r = Math.min(255, Math.round(((num >> 16) & 0xff) + (255 - ((num >> 16) & 0xff)) * 0.45));
  const g = Math.min(255, Math.round(((num >> 8) & 0xff) + (255 - ((num >> 8) & 0xff)) * 0.45));
  const b = Math.min(255, Math.round((num & 0xff) + (255 - (num & 0xff)) * 0.45));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Intelligent topic theme token generator based on semantic keywords and category.
 * Guaranteed 0ms latency with vibrant, high-contrast palettes in both light and dark modes.
 */
function getSemanticThemeTokens(topicName: string, category: string): string {
  const text = `${topicName} ${category}`.toLowerCase();
  let primary = "#10b981";
  let primaryDark = "#047857";
  let primaryDarkModeText = "#34d399";
  let secondary = "#3b82f6";
  let accent = "#f59e0b";

  if (/festival|chaviti|ganesh|religion|hindu|culture|god|temple|tradition/i.test(text)) {
    primary = "#ea580c";
    primaryDark = "#c2410c";
    primaryDarkModeText = "#fb923c";
    secondary = "#eab308";
    accent = "#d97706";
  } else if (
    /\b(consumer electronics|smartphone|phone|realme|xiaomi|samsung|galaxy|iphone|pixel|laptop|hardware|gadget)\b/i.test(
      text
    )
  ) {
    primary = "#2563eb";
    primaryDark = "#1d4ed8";
    primaryDarkModeText = "#60a5fa";
    secondary = "#06b6d4";
    accent = "#8b5cf6";
  } else if (/\b(video game|action-adventure game|esport|rockstar games|playstation|xbox|gaming & entertainment)\b/i.test(text)) {
    primary = "#e11d48";
    primaryDark = "#be123c";
    primaryDarkModeText = "#fb7185";
    secondary = "#8b5cf6";
    accent = "#06b6d4";
  } else if (/vitamin|nutrient|nutrition|dietary|mineral|health|medic|bio|pharma/i.test(text)) {
    primary = "#059669";
    primaryDark = "#047857";
    primaryDarkModeText = "#34d399";
    secondary = "#0284c7";
    accent = "#ea580c";
  } else if (/quantum|qubit/i.test(text)) {
    primary = "#7c3aed";
    primaryDark = "#6d28d9";
    primaryDarkModeText = "#a78bfa";
    secondary = "#06b6d4";
    accent = "#f43f5e";
  } else if (
    /\b(tech|technology|software|computing|algorithm|cyber|cloud|developer)\b/i.test(text) ||
    /\bai\b/i.test(text)
  ) {
    primary = "#2563eb";
    primaryDark = "#1d4ed8";
    primaryDarkModeText = "#60a5fa";
    secondary = "#0d9488";
    accent = "#8b5cf6";
  } else if (/science|physics|fusion|energy|astronomy|space|chemical/i.test(text)) {
    primary = "#0284c7";
    primaryDark = "#0369a1";
    primaryDarkModeText = "#38bdf8";
    secondary = "#6366f1";
    accent = "#f59e0b";
  } else if (/finance|money|stock|market|valuation|invest|crypto|bank/i.test(text)) {
    primary = "#1d4ed8";
    primaryDark = "#1e40af";
    primaryDarkModeText = "#60a5fa";
    secondary = "#059669";
    accent = "#d97706";
  } else if (/history|empire|war|republic|ancient|rome|revolution/i.test(text)) {
    primary = "#9a3412";
    primaryDark = "#7c2d12";
    primaryDarkModeText = "#fdba74";
    secondary = "#b45309";
    accent = "#dc2626";
  }

  return `
:root {
  --color-bg: #f8fafc;
  --color-surface: #ffffff;
  --color-ink: #0f172a;
  --color-primary: ${primary};
  --color-primary-dark: ${primaryDark};
  --color-secondary: ${secondary};
  --color-accent: ${accent};
  --color-alert: #ef4444;
  --color-rule: #e2e8f0;
  --color-chart-1: ${primary};
  --color-chart-2: ${secondary};
  --color-chart-3: #8b5cf6;
  --color-chart-4: ${accent};
}
.dark {
  --color-bg: #0b0f19;
  --color-surface: #1e293b;
  --color-ink: #f8fafc;
  --color-primary: ${primary};
  --color-primary-dark: ${primaryDarkModeText};
  --color-secondary: ${lightenHexForDarkMode(secondary, "#60a5fa")};
  --color-accent: ${lightenHexForDarkMode(accent, "#fbbf24")};
  --color-alert: #f87171;
  --color-rule: #334155;
}
`;
}

/**
 * Fast visual styling agent: Generates custom theme tokens with a strict 4s timeout.
 * Falls back immediately to semantic tokens to guarantee zero-delay dashboard building.
 */
async function generateTopicThemeTokens(
  topicName: string,
  category: string,
  apiKey: string,
  model: string
): Promise<string> {
  const fallbackTokens = getSemanticThemeTokens(topicName, category);
  if (!apiKey) return fallbackTokens;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const openai = new OpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey,
      timeout: 4000,
      maxRetries: 0,
    });

    const systemPrompt = `You are a theme palette expert.
Generate CSS hex colors for the topic and category.
Return ONLY valid JSON:
{
  "primary": "#hex",
  "primary_dark": "#hex",
  "secondary": "#hex",
  "accent": "#hex"
}`;

    const completion = await openai.chat.completions.create(
      {
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Topic: "${topicName}", Category: "${category}"` },
        ],
        temperature: 0.3,
        max_tokens: 400,
      },
      { signal: controller.signal }
    );
    clearTimeout(timer);

    const content = completion.choices[0]?.message?.content || "";
    const parsed = extractCleanJson(content);
    const hexPattern = /^#[0-9a-f]{6}$/i;
    if (!parsed || typeof parsed.primary !== "string" || !hexPattern.test(parsed.primary.trim())) {
      return fallbackTokens;
    }

    const primary = parsed.primary.trim();
    const primaryDark =
      typeof parsed.primary_dark === "string" && hexPattern.test(parsed.primary_dark.trim())
        ? parsed.primary_dark.trim()
        : primary;
    const secondary =
      typeof parsed.secondary === "string" && hexPattern.test(parsed.secondary.trim())
        ? parsed.secondary.trim()
        : "#3b82f6";
    const accent =
      typeof parsed.accent === "string" && hexPattern.test(parsed.accent.trim())
        ? parsed.accent.trim()
        : "#f59e0b";

    return `
:root {
  --color-bg: #f8fafc;
  --color-surface: #ffffff;
  --color-ink: #0f172a;
  --color-primary: ${primary};
  --color-primary-dark: ${primaryDark};
  --color-secondary: ${secondary};
  --color-accent: ${accent};
  --color-alert: #ef4444;
  --color-rule: #e2e8f0;
  --color-chart-1: ${primary};
  --color-chart-2: ${secondary};
  --color-chart-3: #8b5cf6;
  --color-chart-4: ${accent};
}
.dark {
  --color-bg: #0b0f19;
  --color-surface: #1e293b;
  --color-ink: #f8fafc;
  --color-primary: ${primary};
  --color-primary-dark: ${lightenHexForDarkMode(primary, "#34d399")};
  --color-secondary: ${lightenHexForDarkMode(secondary, "#60a5fa")};
  --color-accent: ${lightenHexForDarkMode(accent, "#fbbf24")};
  --color-alert: #f87171;
  --color-rule: #334155;
}
`;
  } catch {
    clearTimeout(timer);
    return fallbackTokens;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Send a JSON object." }, { status: 400 });
    }
    const { researchId, topicId } = body as { researchId?: unknown; topicId?: unknown };
    if (typeof researchId !== "number" || !Number.isSafeInteger(researchId) ||
        researchId < 1 || typeof topicId !== "string" || !topicId.trim()) {
      return NextResponse.json({ error: "Invalid researchId or topicId" }, { status: 400 });
    }

    const researchRow = db
      .prepare("SELECT id, topic_id, research_json FROM research_data WHERE id = ?")
      .get(researchId) as ResearchRow | undefined;
    if (!researchRow) {
      return NextResponse.json({ error: "Research record not found" }, { status: 404 });
    }

    const topicRow = db
      .prepare("SELECT id, slug, display_name FROM topics WHERE slug = ? AND id > 0")
      .get(topicId.trim()) as TopicRow | undefined;
    if (!topicRow) {
      return NextResponse.json({ error: "Topic not found" }, { status: 404 });
    }
    if (researchRow.topic_id !== topicRow.id) {
      return NextResponse.json({ error: "Research does not belong to this topic." }, { status: 400 });
    }

    let parsedResearch: DashboardInputData;
    try {
      parsedResearch = JSON.parse(researchRow.research_json) as DashboardInputData;
    } catch {
      parsedResearch = { topic_name: topicRow.display_name };
    }

    const { apiKey, model } = getOpenRouterConfig();

    const designTokens = await generateTopicThemeTokens(
      parsedResearch.topic_name || topicRow.display_name,
      parsedResearch.category || "General",
      apiKey,
      model
    );

    const rawHtml = generateDeterministicDashboard(parsedResearch, designTokens);
    const cleanHtml = sanitizeDashboardHtml(rawHtml);

    const existing = db
      .prepare("SELECT id FROM dashboards WHERE research_id = ?")
      .get(researchRow.id) as ExistingDashboardRow | undefined;

    let dashboardId: number;
    if (existing) {
      db.prepare(
        "UPDATE dashboards SET topic_id = ?, html_content = ?, version = version + 1, created_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).run(topicRow.id, cleanHtml, existing.id);
      dashboardId = existing.id;
    } else {
      const insertDash = db.prepare(`
        INSERT INTO dashboards (topic_id, research_id, html_content) 
        VALUES (?, ?, ?)
      `);
      const info = insertDash.run(topicRow.id, researchRow.id, cleanHtml);
      dashboardId = Number(info.lastInsertRowid);
    }

    revalidatePath("/browse");
    revalidatePath(`/dashboard/${topicRow.slug}`);

    return NextResponse.json({
      success: true,
      dashboardId,
      slug: topicRow.slug,
    });
  } catch (error: unknown) {
    console.error("[Dashboard Generate API Error]:", error);
    const message =
      error instanceof Error
        ? error.message
        : "An unexpected error occurred during dashboard building.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
