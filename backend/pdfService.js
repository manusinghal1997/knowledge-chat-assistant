async function extractPages(buffer) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(buffer),
    stopAtErrors: true,
  });

  try {
    const pdf = await task.promise;
    const pages = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();

      const text = content.items
        .filter(item => typeof item.str === "string")
        .map(item => item.str + (item.hasEOL ? "\n" : " "))
        .join("")
        .trim();

      if (text) pages.push({ pageNumber, text });
    }

    return { pageCount: pdf.numPages, pages };
  } finally {
    await task.destroy();
  }
}

function chunkPages(pages, size = 1500, overlap = 200) {
  if (!Number.isSafeInteger(size) || size <= 0) {
    throw new RangeError("Chunk size must be a positive integer.");
  }
  if (!Number.isSafeInteger(overlap) || overlap < 0 || overlap >= size) {
    throw new RangeError("Overlap must be an integer from zero to size minus one.");
  }

  const chunks = [];
  const step = size - overlap;
  for (const { pageNumber, text } of pages) {
    let chunkIndex = 0;
    for (let start = 0; start < text.length; start += step) {
      const end = Math.min(start + size, text.length);
      chunks.push({ pageNumber, chunkIndex, text: text.slice(start, end) });
      if (end === text.length) break;
      chunkIndex++;
    }
  }
  return chunks;
}

module.exports = { extractPages, chunkPages };
