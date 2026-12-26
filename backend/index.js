const express = require("express");
const multer = require("multer");
const { randomUUID } = require("node:crypto");
require("dotenv").config();
const { askModel } = require("./modelService");
const { retrieve } = require("./agentService");
const { extractPages, chunkPages } = require("./pdfService");
const { indexChunks, searchChunks } = require("./searchService");

const app = express();
const documents = new Map();
const MAX_DOCUMENTS = 5;

app.use(express.json());

const PORT = process.env.PORT || 3000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
});

app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "OK" });
});

app.post("/api/chat", async (req, res) => {
  const question = req.body?.question ?? req.body?.message;
  if (typeof question !== "string" || !question.trim()) {
    return res.status(400).json({ error: { code: "EMPTY_QUESTION", message: "Enter a question." } });
  }
  const mode = req.body.mode ?? "traditional";
  if (!["traditional", "agentic"].includes(mode)) {
    return res.status(400).json({ error: { code: "INVALID_MODE", message: "Choose traditional or agentic mode." } });
  }
  try {
    if (mode === "agentic") {
      const result = await retrieve(question.trim(), documents);
      return res.json({ ...result, response: result.answer });
    }
    const hits = await searchChunks(documents, question.trim());
    const result = await askModel(question.trim(), hits);
    res.json({ ...result, response: result.answer });
  } catch (error) {
    const invalid = error.cause === "INVALID_CITATIONS";
    res.status(502).json({ error: {
      code: invalid ? "INVALID_CITATIONS" : "ANSWER_UNAVAILABLE",
      message: invalid ? error.message : "Could not retrieve evidence or generate an answer.",
    } });
  }
}); 

app.get("/api/documents", (req, res) => {
  res.json({ documents: Array.from(documents.values(), doc => doc.metadata) });
});

app.post("/api/documents", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: { code: "MISSING_FILE", message: "Send one file in the 'file' field." },
    });
  }

  try {
    const { pageCount, pages } = await extractPages(req.file.buffer);
    if (pages.length === 0) {
      return res.status(422).json({
        error: { code: "NO_TEXT", message: "This PDF has no extractable text." },
      });
    }

    const id = randomUUID();
    const fileName = req.file.originalname;
    const chunks = await indexChunks(chunkPages(pages), id, fileName);
    if (documents.size >= MAX_DOCUMENTS) {
      return res.status(409).json({
        error: { code: "DOCUMENT_LIMIT", message: "This session already contains 5 documents." },
      });
    }

    const metadata = {
      id,
      fileName,
      pageCount,
      chunkCount: chunks.length,
    };
    documents.set(metadata.id, { metadata, chunks });
    res.status(201).json(metadata);
  } catch (error) {
    console.error('Error occurred:', error);
    res.status(500).json({ error: { code: "INDEX_FAILED", message: "Could not read or index this PDF. Check the backend terminal." } });
  }
});

app.post("/api/search", async (req, res) => {
  const { query, documentId } = req.body || {};
  if (typeof query !== "string" || !query.trim()) {
    return res.status(400).json({ error: { code: "EMPTY_QUERY", message: "Enter a search question." } });
  }
  if (documentId !== undefined && !documents.has(documentId)) {
    return res.status(404).json({ error: { code: "UNKNOWN_DOCUMENT", message: "Document not found." } });
  }
  try {
    const hits = await searchChunks(documents, query.trim(), documentId);
    res.json({ hits });
  } catch (error) {
    console.error("Search failed:", error.message);
    res.status(503).json({ error: { code: "SEARCH_UNAVAILABLE", message: "Could not search the documents." } });
  }
});

app.use((error, req, res, next) => {
  if (!(error instanceof multer.MulterError)) return next(error);

  const tooLarge = error.code === "LIMIT_FILE_SIZE";
  res.status(tooLarge ? 413 : 400).json({
    error: {
      code: error.code,
      message: tooLarge ? "File exceeds the 5 MB limit." : "Send one file in the 'file' field.",
    },
  });
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
