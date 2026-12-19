const sequence = /^\{sequence:\s*([^}]+)\}[ \t]*$/mu;
const comment = /^\{(?:comment|c):[ \t]*([^}]*)\}[ \t]*\n?/u;
const chord = /\[([^\]\n]+)\]/gu;

export function sectionText(part: { type: string; name: string; body: string }) {
  return `{start_of_${part.type}: ${part.name}}\n${part.body}\n{end_of_${part.type}}`;
}

export function readScore(source: string, first: string) {
  // Keep the original text around each editable range, including metadata and unknown directives.
  const parts = [
    ...source.matchAll(/^\{start_of_(\w+):[ \t]*([^}]+)\}[ \t]*\n([\s\S]*?)^\{end_of_\1\}/gmu),
  ].map(([raw, type, name, body]) => ({
    raw,
    type: type ?? 'verse',
    name: name?.trim() ?? first,
    body: body?.replace(/\n$/u, '') ?? '',
  }));
  let normalized = source;
  if (!parts.length) {
    const body = source.replace(/^(?:(?:\{[^}]+\}|#.*)?\n)+/u, '');
    const part = { type: 'verse', name: first, body };
    const raw = sectionText(part);
    normalized = source.slice(0, source.length - body.length) + raw;
    parts.push({ ...part, raw });
  }
  const names = parts.map((part) => part.name);
  const order = source
    .match(sequence)?.[1]
    ?.split(',')
    .map((name) => name.trim())
    .filter((name) => names.includes(name));
  return { parts, source: normalized, order: order?.length ? order : names };
}

export function arrange(source: string, order: string[]) {
  const line = `{sequence: ${order.join(', ')}}`;
  return sequence.test(source) ? source.replace(sequence, () => line) : `${line}\n${source}`;
}

export function readLyrics(body: string) {
  const cue = body.match(comment)?.[1] ?? '';
  const anchors: { at: number; symbol: string }[] = [];
  let hidden = 0;
  const text = body
    .replace(comment, '')
    .replaceAll(chord, (whole: string, symbol: string, index: number) => {
      anchors.push({ at: index - hidden, symbol });
      hidden += whole.length;
      return '';
    });
  return { cue, anchors, text };
}

export function writeLyrics(lyrics: ReturnType<typeof readLyrics>) {
  let { text } = lyrics;
  for (const { at, symbol } of lyrics.anchors.toSorted((a, b) => a.at - b.at).toReversed()) {
    text = `${text.slice(0, at)}[${symbol}]${text.slice(at)}`;
  }
  return lyrics.cue ? `{comment: ${lyrics.cue}}\n${text}` : text;
}

export function changeLyrics(lyrics: ReturnType<typeof readLyrics>, text: string) {
  const original = lyrics.text;
  let left = 0;
  let end = original.length;
  const delta = text.length - original.length;
  while (left < original.length && original[left] === text[left]) {
    left += 1;
  }
  while (end > left && end + delta > left && original[end - 1] === text[end + delta - 1]) {
    end -= 1;
  }
  const anchors = lyrics.anchors.map(({ at, symbol }) => {
    if (at >= end && end < original.length) {
      return { at: at + delta, symbol };
    }
    return { at: Math.min(at, end + delta), symbol };
  });
  return writeLyrics({ text, anchors, cue: lyrics.cue });
}

export function unknownChords(source: string) {
  return [...new Set(readLyrics(source).anchors.map(({ symbol }) => symbol))].filter(
    (symbol) =>
      !/^(?:N\.C\.|[A-G][#♯b♭]?(?:(?:maj|min|dim|aug|sus|add|no|m|M|Δ|ø|°|[0-9()+#♯b♭-])+)?(?:\/[A-G][#♯b♭]?)?)$/u.test(
        symbol,
      ),
  );
}
