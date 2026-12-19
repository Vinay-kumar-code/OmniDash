import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import Database from "better-sqlite3";
import { getOrCreateTopic } from "../lib/topics.ts";

function setup(t) {
  const db = new Database(":memory:");
  t.after(() => db.close());
  db.exec("CREATE TABLE topics (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL)");
  const add = db.transaction((name) => getOrCreateTopic(db, name));
  return { db, add: (name) => add.immediate(name) };
}

test("same normalized topic reuses the original URL, but colliding punctuation does not", (t) => {
  const { add, db } = setup(t);
  db.prepare("INSERT INTO topics VALUES (42, 'c-plus-plus', 'C++')").run();
  const existing = add(" C++ ");
  const colliding = add("C Plus Plus");
  assert.deepEqual(existing, { id: 42, slug: "c-plus-plus", display_name: "C++" });
  assert.notEqual(colliding.slug, existing.slug);
  assert.equal(add("c  plus plus").id, colliding.id);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM topics").get().count, 2);
});

test("non-Latin topics have stable URLs, and the internal upload topic stays reserved", (t) => {
  const { db, add } = setup(t);
  db.prepare("INSERT INTO topics VALUES (-1, 'dummy', 'Dummy')").run();
  const topic = add("日本語　辞典");
  assert.equal(add("日本語 辞典").id, topic.id);
  const dummy = add("Dummy");
  assert.ok(dummy.id > 0);
  assert.notEqual(dummy.slug, "dummy");
  assert.equal(add("dummy").id, dummy.id);
});

test("existing non-Latin URL is preserved for a previously stored topic", (t) => {
  const { db, add } = setup(t);
  const topic = "日本語";
  const original = "topic-" + createHash("sha256").update(topic).digest("hex").slice(0, 10);
  db.prepare("INSERT INTO topics VALUES (7, ?, ?)").run(original, topic);
  assert.equal(add(topic).slug, original);
});
