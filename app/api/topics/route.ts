import { NextResponse } from "next/server";
import db from "@/lib/db";

export const dynamic = "force-dynamic";

interface TopicSummaryRow {
  slug: string;
  display_name: string;
  last_updated: string;
}

export async function GET() {
  try {
    const topics = db
      .prepare(
        `
      SELECT t.slug, t.display_name, MAX(d.created_at) as last_updated 
      FROM topics t
      JOIN dashboards d ON d.topic_id = t.id
      WHERE t.id > 0
      GROUP BY t.id
      ORDER BY last_updated DESC, MAX(d.id) DESC
    `
      )
      .all() as TopicSummaryRow[];

    return NextResponse.json(topics);
  } catch (error: unknown) {
    console.error("Topics fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch topics" }, { status: 500 });
  }
}
