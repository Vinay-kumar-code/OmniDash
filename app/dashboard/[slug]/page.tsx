import db from "@/lib/db";
import DashboardFrame from "@/components/DashboardFrame";
import DashboardToolbar from "@/components/DashboardToolbar";
import { notFound } from "next/navigation";
import {
  generateDeterministicDashboard,
  sanitizeDashboardHtml,
  DashboardInputData,
} from "@/lib/dashboardTemplate";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{
    slug: string;
  }>;
}

interface TopicRow {
  id: number;
  slug: string;
  display_name: string;
}

interface DashboardRow {
  html_content: string;
  display_name: string;
}

interface ResearchRow {
  id: number;
  research_json: string;
}

export default async function DashboardPage({ params }: PageProps) {
  const { slug } = await params;

  const topic = db
    .prepare("SELECT id, slug, display_name FROM topics WHERE slug = ? AND id > 0")
    .get(slug) as TopicRow | undefined;
  if (!topic) {
    notFound();
  }

  let dashboard = db
    .prepare(
      `
    SELECT d.html_content, t.display_name
    FROM dashboards d
    JOIN topics t ON d.topic_id = t.id
    WHERE t.slug = ?
    ORDER BY d.created_at DESC, d.id DESC
    LIMIT 1
  `
    )
    .get(slug) as DashboardRow | undefined;

  // Auto-recovery: If research exists but dashboard wasn't generated yet, build it on the fly
  if (!dashboard) {
    const researchRow = db
      .prepare(
        `
      SELECT id, research_json FROM research_data 
      WHERE topic_id = ? 
      ORDER BY created_at DESC, id DESC 
      LIMIT 1
    `
      )
      .get(topic.id) as ResearchRow | undefined;

    if (researchRow) {
      try {
        const parsed = JSON.parse(researchRow.research_json) as DashboardInputData;
        const rawHtml = generateDeterministicDashboard(parsed);
        const cleanHtml = sanitizeDashboardHtml(rawHtml);

        db.prepare(
          `
          INSERT INTO dashboards (topic_id, research_id, html_content)
          VALUES (?, ?, ?)
        `
        ).run(topic.id, researchRow.id, cleanHtml);

        dashboard = {
          html_content: cleanHtml,
          display_name: topic.display_name,
        };
      } catch (err) {
        console.error("Auto-recovery dashboard generation failed:", err);
      }
    }
  }

  if (!dashboard) {
    notFound();
  }

  return (
    <main className="min-h-screen bg-[var(--color-bg)] flex flex-col">
      <DashboardToolbar displayName={dashboard.display_name} slug={slug} />

      <div className="flex-1 overflow-hidden relative">
        <DashboardFrame html={dashboard.html_content} />
      </div>
    </main>
  );
}
