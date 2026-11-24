import { NextRequest, NextResponse } from "next/server";
import { fileTypeFromBuffer } from "file-type";
import mammoth from "mammoth";
import db from "@/lib/db";
import { extractText } from "unpdf";

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15MB
const MAX_EXTRACTED_CHARS = 200_000;

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const rawFile = formData.get("file");

    if (!(rawFile instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    if (rawFile.size <= 0) {
      return NextResponse.json({ error: "Uploaded file is empty" }, { status: 400 });
    }

    if (rawFile.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File size must be less than 15MB" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await rawFile.arrayBuffer());
    const type = await fileTypeFromBuffer(buffer);
    let extractedText = "";
    let fileType = "";

    const lowerName = rawFile.name.toLowerCase();
    const isTextExtension =
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".md") ||
      lowerName.endsWith(".csv") ||
      lowerName.endsWith(".json") ||
      lowerName.endsWith(".tsv");

    if (type?.mime === "application/pdf" || lowerName.endsWith(".pdf")) {
      fileType = "pdf";
      const uint8 = new Uint8Array(buffer);
      const { text } = await extractText(uint8);
      extractedText = Array.isArray(text) ? text.join("\n") : text || "";
    } else if (
      type?.mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      lowerName.endsWith(".docx")
    ) {
      fileType = "docx";
      const result = await mammoth.extractRawText({ buffer });
      extractedText = result.value;
    } else if (
      isTextExtension ||
      type?.mime === "text/plain" ||
      type?.mime === "text/markdown" ||
      type?.mime === "text/csv"
    ) {
      if (buffer.includes(0)) {
        return NextResponse.json(
          { error: "Binary content is not valid in a plain text file." },
          { status: 400 }
        );
      }
      const ext = lowerName.split(".").pop() || "txt";
      fileType = ext;
      extractedText = buffer.toString("utf-8");
    } else {
      return NextResponse.json(
        { error: "Unsupported file type. Please upload PDF, DOCX, TXT, MD, CSV, TSV, or JSON." },
        { status: 400 }
      );
    }

    const cleanedText = extractedText.trim().slice(0, MAX_EXTRACTED_CHARS);
    if (!cleanedText) {
      return NextResponse.json(
        { error: "Could not extract readable text from the uploaded document." },
        { status: 400 }
      );
    }

    // Reserve id=-1 placeholder row for unattached uploads until linked in /api/research
    db.prepare("INSERT OR IGNORE INTO topics (id, slug, display_name) VALUES (-1, 'dummy', 'Dummy')").run();

    const stmt = db.prepare(
      "INSERT INTO uploaded_files (topic_id, original_filename, file_type, extracted_text) VALUES (?, ?, ?, ?)"
    );
    const info = stmt.run(-1, rawFile.name, fileType, cleanedText);

    return NextResponse.json({ fileId: Number(info.lastInsertRowid) });
  } catch (error: unknown) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Failed to process file" }, { status: 500 });
  }
}
