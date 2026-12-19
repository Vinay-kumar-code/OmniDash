import { createHash } from "node:crypto";
import type Database from "better-sqlite3";

interface TopicRow {
  id: number;
  slug: string;
  display_name: string;
}

function baseSlug(topic: string): string {
  return topic
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\+/g, "-plus")
    .replace(/#/g, "-sharp")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function topicIdentity(topic: string): string {
  return topic.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Resolve collisions without changing any existing dashboard URLs. Call inside a write transaction. */
export function getOrCreateTopic(db: Database.Database, topic: string): TopicRow {
  const identity = topicIdentity(topic);
  const readableSlug = baseSlug(topic);
  const digest = createHash("sha256").update(identity).digest("hex").slice(0, 12);
  const legacyDigest = createHash("sha256").update(topic).digest("hex").slice(0, 10);
  const canUseReadable = readableSlug && readableSlug !== "dummy";
  const preferred = canUseReadable ? readableSlug : `topic-${digest}`;
  const distinctSlug = canUseReadable ? `${readableSlug}-${digest}` : preferred;
  const lookup = db.prepare("SELECT id, slug, display_name FROM topics WHERE slug = ?");
  const insert = db.prepare("INSERT INTO topics (slug, display_name) VALUES (?, ?)");

  const isMatch = (row: TopicRow | undefined): row is TopicRow =>
    !!row && row.id > 0 && topicIdentity(row.display_name) === identity;

  if (!canUseReadable) {
    const legacy = lookup.get(`topic-${legacyDigest}`) as TopicRow | undefined;
    if (isMatch(legacy)) return legacy;
  }

  for (let suffix = 0; ; suffix++) {
    const slug = suffix === 0 ? preferred :
      suffix === 1 && canUseReadable ? distinctSlug : `${distinctSlug}-${suffix}`;
    const existing = lookup.get(slug) as TopicRow | undefined;
    if (isMatch(existing)) return existing;
    if (!existing) {
      const result = insert.run(slug, topic);
      return { id: Number(result.lastInsertRowid), slug, display_name: topic };
    }
  }
}
