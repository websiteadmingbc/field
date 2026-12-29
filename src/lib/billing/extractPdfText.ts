type PdfTextItem = {
  str: string
  x: number
  y: number
}

function isTextItem(item: unknown): item is { str: string; transform: number[] } {
  return Boolean(
    item &&
      typeof item === 'object' &&
      'str' in item &&
      typeof (item as { str: unknown }).str === 'string' &&
      'transform' in item &&
      Array.isArray((item as { transform: unknown }).transform),
  )
}

function groupLines(items: PdfTextItem[]): string[] {
  const rows: Array<{ y: number; parts: PdfTextItem[] }> = []
  for (const item of items) {
    if (!item.str.trim()) continue
    const row = rows.find((candidate) => Math.abs(candidate.y - item.y) < 3)
    if (row) row.parts.push(item)
    else rows.push({ y: item.y, parts: [item] })
  }

  return rows
    .sort((a, b) => b.y - a.y)
    .map((row) =>
      row.parts
        .sort((a, b) => a.x - b.x)
        .map((part) => part.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
}

export async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default

  const data = new Uint8Array(await file.arrayBuffer())
  const pdf = await pdfjs.getDocument({ data }).promise
  const pages: string[] = []

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    const items: PdfTextItem[] = []
    for (const item of content.items) {
      if (!isTextItem(item)) continue
      items.push({
        str: item.str,
        x: item.transform[4] ?? 0,
        y: item.transform[5] ?? 0,
      })
    }
    pages.push(groupLines(items).join('\n'))
  }

  return pages.join('\n')
}
