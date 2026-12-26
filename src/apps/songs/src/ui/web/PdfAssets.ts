// The offline reader caches HTML dependencies automatically. These two modules load
// only when a musician opens a score, so also register their local build URLs.
export function pdfAssets() {
  const renderer = new URL('pdfjs-dist/build/pdf.min.mjs', import.meta.url).href;
  const worker = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  return { renderer, worker };
}
