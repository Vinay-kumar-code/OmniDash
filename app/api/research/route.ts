import { NextRequest, NextResponse } from "next/server";
import db from "@/lib/db";
import { getOpenRouterConfig } from "@/lib/settings";
import { getOrCreateTopic } from "@/lib/topics";
import { executeResearchSwarm } from "@/lib/agents/researchSwarm";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

interface UploadedFileRow {
  extracted_text: string | null;
}

export async function POST(req: NextRequest) {
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Send a JSON object." }, { status: 400 });
    }

    const { topic, fileId, fastTrack } = body as {
      topic?: unknown;
      fileId?: unknown;
      fastTrack?: unknown;
    };

    if (typeof topic !== "string" || !topic.trim()) {
      return NextResponse.json({ error: "Topic is required" }, { status: 400 });
    }
    if (fastTrack !== undefined && typeof fastTrack !== "boolean") {
      return NextResponse.json({ error: "fastTrack must be a boolean." }, { status: 400 });
    }
    if (fileId != null && (typeof fileId !== "number" || !Number.isSafeInteger(fileId) || fileId < 1)) {
      return NextResponse.json({ error: "Invalid file ID. Please upload the document again." }, { status: 400 });
    }

    const trimmedTopic = topic.trim();
    const uploaded =
      typeof fileId === "number"
        ? (db.prepare("SELECT extracted_text FROM uploaded_files WHERE id = ?").get(fileId) as
            UploadedFileRow | undefined)
        : null;
    if (uploaded === undefined) {
      return NextResponse.json({ error: "Document not found. Please upload it again." }, { status: 404 });
    }

    const fileText = uploaded?.extracted_text || "";

    const {
      apiKey,
      model,
      fallbackModels,
      tavilyApiKey,
      braveApiKey,
      firecrawlApiKey,
      searchProvider,
    } = getOpenRouterConfig();

    const isFastTrack = fastTrack === true;
    if (isFastTrack && fileText) {
      return NextResponse.json(
        { error: "Fast-track cannot use an uploaded document. Retry research or remove the document." },
        { status: 400 }
      );
    }
    if (!apiKey && !isFastTrack) {
      return NextResponse.json(
        { error: "OpenRouter API Key is missing. Please set your key in Settings." },
        { status: 400 }
      );
    }

    // Spawn autonomous research agent with web grounding and fallback cascade
    const swarmResult = await executeResearchSwarm(
      trimmedTopic,
      fileText.slice(0, 6000),
      {
        apiKey,
        model,
        fallbackModels,
        tavilyApiKey,
        braveApiKey,
        firecrawlApiKey,
        searchProvider,
      },
      isFastTrack
    );

    if (fileText && !swarmResult.modelUsed) {
      return NextResponse.json(
        { error: "The research model was unavailable. Retry or select a different model to use your document." },
        { status: 503 }
      );
    }

    const finalResearchJson = JSON.stringify(swarmResult.data);

    const saveResearch = db.transaction(() => {
      const topicRow = getOrCreateTopic(db, trimmedTopic);
      if (typeof fileId === "number") {
        db.prepare("UPDATE uploaded_files SET topic_id = ? WHERE id = ?").run(topicRow.id, fileId);
      }
      const info = db.prepare(`
        INSERT INTO research_data (topic_id, research_json, uploaded_file_summary)
        VALUES (?, ?, ?)
      `).run(topicRow.id, finalResearchJson, fileText ? "Included Context" : null);
      return { researchId: Number(info.lastInsertRowid), slug: topicRow.slug };
    });
    const { researchId, slug } = saveResearch.immediate();

    return NextResponse.json({
      researchId,
      slug,
      topic: trimmedTopic,
      agents: swarmResult.agents,
      durationMs: swarmResult.durationMs,
    });
  } catch (error: unknown) {
    console.error("[Research API Error]:", error);
    const message =
      error instanceof Error ? error.message : "An unexpected error occurred during research.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
