const modelId = process.env.EMBEDDING_MODEL || "Xenova/all-MiniLM-L6-v2";
let extractorPromise;

async function embedTexts(texts) {
  if (!extractorPromise) {
    extractorPromise = import("@huggingface/transformers")
      .then(({ pipeline }) => pipeline("feature-extraction", modelId, { dtype: "q8" }))
      .catch(error => {
        extractorPromise = undefined;
        throw error;
      });
  }
  const extractor = await extractorPromise;
  const result = await extractor(texts, { pooling: "mean", normalize: true });
  return result.tolist();
}

async function indexChunks(chunks, documentId, fileName) {
  const indexed = [];
  const batchSize = 8;
  for (let start = 0; start < chunks.length; start += batchSize) {
    const batch = chunks.slice(start, start + batchSize);
    const vectors = await embedTexts(batch.map(chunk => chunk.text));
    batch.forEach((chunk, i) => indexed.push({
      ...chunk, id: documentId + ":" + (start + i), documentId, fileName, embedding: vectors[i],
    }));
  }
  return indexed;
}

function cosineSimilarity(a, b) {
  if (a.length !== b.length) throw new RangeError("Embedding dimensions must match.");
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return normA && normB ? dot / (Math.sqrt(normA) * Math.sqrt(normB)) : 0;
}

async function searchChunks(documents, query, documentId) {
  const candidates = [];
  for (const { metadata, chunks } of documents.values()) {
    if (!documentId || metadata.id === documentId) candidates.push(...chunks);
  }
  if (!candidates.length) return [];
  const [queryVector] = await embedTexts([query]);
  return candidates.map(({ embedding, ...chunk }) => ({
    ...chunk, score: cosineSimilarity(queryVector, embedding),
  })).sort((a, b) => b.score - a.score).slice(0, 5);
}

module.exports = { indexChunks, searchChunks, cosineSimilarity };
