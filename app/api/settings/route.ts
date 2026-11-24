import { NextRequest, NextResponse } from "next/server";
import {
  getOpenRouterConfig,
  setSetting,
  setFallbackModels,
  setTavilyApiKey,
  setBraveApiKey,
  setFirecrawlApiKey,
  setSearchProviderPreference,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

function maskKey(key: string, visiblePrefix = 6): { isSet: boolean; masked: string } {
  const isSet = Boolean(key && key.length > 5);
  return {
    isSet,
    masked: isSet ? `${key.substring(0, visiblePrefix)}••••••••${key.slice(-4)}` : "",
  };
}

function buildSettingsPayload() {
  const config = getOpenRouterConfig();
  const openrouter = maskKey(config.apiKey, 8);
  const tavily = maskKey(config.tavilyApiKey, 6);
  const brave = maskKey(config.braveApiKey, 6);
  const firecrawl = maskKey(config.firecrawlApiKey, 6);

  return {
    isApiKeySet: openrouter.isSet,
    apiKeyMasked: openrouter.masked,
    isTavilyKeySet: tavily.isSet,
    tavilyKeyMasked: tavily.masked,
    isBraveKeySet: brave.isSet,
    braveKeyMasked: brave.masked,
    isFirecrawlKeySet: firecrawl.isSet,
    firecrawlKeyMasked: firecrawl.masked,
    searchProvider: config.searchProvider,
    model: config.model,
    fallbackModels: config.fallbackModels,
  };
}

export async function GET() {
  try {
    return NextResponse.json(buildSettingsPayload());
  } catch (error: unknown) {
    console.error("GET settings error:", error);
    return NextResponse.json({ error: "Failed to fetch settings" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      apiKey?: unknown;
      model?: unknown;
      fallbackModels?: unknown;
      tavilyApiKey?: unknown;
      braveApiKey?: unknown;
      firecrawlApiKey?: unknown;
      searchProvider?: unknown;
    };

    if (typeof body.apiKey === "string") {
      const trimmed = body.apiKey.trim();
      if (trimmed.length > 0) {
        setSetting("openrouter_api_key", trimmed);
      }
    }

    if (typeof body.model === "string") {
      const trimmedModel = body.model.trim();
      if (trimmedModel.length > 0) {
        setSetting("openrouter_model", trimmedModel);
      }
    }

    if (Array.isArray(body.fallbackModels) || typeof body.fallbackModels === "string") {
      setFallbackModels(body.fallbackModels as string[] | string);
    }

    if (typeof body.tavilyApiKey === "string") {
      setTavilyApiKey(body.tavilyApiKey);
    }

    if (typeof body.braveApiKey === "string") {
      setBraveApiKey(body.braveApiKey);
    }

    if (typeof body.firecrawlApiKey === "string") {
      setFirecrawlApiKey(body.firecrawlApiKey);
    }

    if (typeof body.searchProvider === "string") {
      setSearchProviderPreference(body.searchProvider);
    }

    return NextResponse.json({
      success: true,
      ...buildSettingsPayload(),
    });
  } catch (error: unknown) {
    console.error("POST settings error:", error);
    return NextResponse.json({ error: "Failed to update settings" }, { status: 500 });
  }
}
