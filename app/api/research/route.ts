import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import db from "@/lib/db";
import { getOpenRouterConfig } from "@/lib/settings";
import { executeResearchSwarm } from "@/lib/agents/researchSwarm";

export const maxDuration = 120;
export const dynamic = "force-dynamic";

interface TopicRow {
  id: number;
  slug: string;
  display_name: string;
}

interface UploadedFileRow {
  extracted_text: string | null;
}

function createTopicSlug(topic: string): string {
  const normalized = topic
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\+/g, "-plus")
    .replace(/#/g, "-sharp");

  let slug = normalized
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!slug || slug === "dummy") {
    const hash = crypto.createHash("sha256").update(topic).digest("hex").slice(0, 10);
    slug = `topic-${hash}`;
  }

  return slug;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      topic?: unknown;
      fileId?: unknown;
      fastTrack?: unknown;
    };
    const { topic, fileId, fastTrack } = body;

    if (typeof topic !== "string" || !topic.trim()) {
      return NextResponse.json({ error: "Topic is required" }, { status: 400 });
    }

    const trimmedTopic = topic.trim();
    const slug = createTopicSlug(trimmedTopic);

    // Check if topic exists in DB (ignore internal dummy placeholder topic id <= 0)
    let topicRow = db
      .prepare("SELECT id, slug, display_name FROM topics WHERE slug = ? AND id > 0")
      .get(slug) as TopicRow | undefined;

    if (!topicRow) {
      const insert = db.prepare("INSERT INTO topics (slug, display_name) VALUES (?, ?)");
      const info = insert.run(slug, trimmedTopic);
      topicRow = {
        id: Number(info.lastInsertRowid),
        slug,
        display_name: trimmedTopic,
      };
    }

    let fileText = "";
    const parsedFileId =
      typeof fileId === "number" && Number.isInteger(fileId) && fileId > 0 ? fileId : null;
    if (parsedFileId !== null) {
      const fileRow = db
        .prepare("SELECT extracted_text FROM uploaded_files WHERE id = ?")
        .get(parsedFileId) as UploadedFileRow | undefined;
      if (fileRow) {
        fileText = fileRow.extracted_text || "";
        db.prepare("UPDATE uploaded_files SET topic_id = ? WHERE id = ?").run(
          topicRow.id,
          parsedFileId
        );
      }
    }

    const {
      apiKey,
      model,
      fallbackModels,
      tavilyApiKey,
      braveApiKey,
      firecrawlApiKey,
      searchProvider,
    } = getOpenRouterConfig();

    const isFastTrack = Boolean(fastTrack);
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

    const finalResearchJson = JSON.stringify(swarmResult.data);

    const insertResearch = db.prepare(`
      INSERT INTO research_data (topic_id, research_json, uploaded_file_summary) 
      VALUES (?, ?, ?)
    `);
    const info = insertResearch.run(
      topicRow.id,
      finalResearchJson,
      fileText ? "Included Context" : null
    );

    return NextResponse.json({
      researchId: Number(info.lastInsertRowid),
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
