export const keys = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
export type Key = (typeof keys)[number];

const sharps = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const flats = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
const chord = /\[([A-G][#♯b♭]?[^\s[\]]*)\]/gu;

export function shapesFor(key: Key, capo: number): Key {
  return keys[(keys.indexOf(key) - capo + 12) % 12] ?? key;
}

function pitch(note: string) {
  const offset = Number(note.endsWith('♯')) - Number(note.endsWith('♭'));
  return (sharps.indexOf(note.charAt(0)) + offset + 12) % 12;
}

export function transposeChart(chart: string, change: { from: Key; to: Key }) {
  const shift = keys.indexOf(change.to) - keys.indexOf(change.from);
  if (!shift) {
    return chart;
  }
  const names = change.to === 'F' || change.to.endsWith('♭') ? flats : sharps;
  return chart.replaceAll(chord, (_, symbol: string) => {
    const transposed = symbol.replaceAll(
      /(^|\/)([A-G][#♯b♭]?)/gu,
      (match, prefix: string, note: string) => {
        const index = (pitch(note.replace('#', '♯').replace('b', '♭')) + shift + 12) % 12;
        const name = change.to === 'F♯' && index === 5 ? 'E♯' : names[index];
        return name ? prefix + name : match;
      },
    );
    return `[${transposed}]`;
  });
}

export function chartSections(chart: string) {
  const sections: { title: string; lines: string[]; position: number }[] = [];
  for (const line of chart.split(/\r?\n/u)) {
    if (line.startsWith('# ')) {
      sections.push({ title: line.slice(2), lines: [], position: sections.length });
    } else if (line.trim()) {
      if (!sections.length) {
        sections.push({ title: '', lines: [], position: 0 });
      }
      sections.at(-1)?.lines.push(line);
    }
  }
  return sections;
}

export function lyrics(line: string) {
  return line.replaceAll(chord, '');
}

export function syllables(word: string) {
  const parts = word.split(chord);
  const fragments = [{ symbol: '', text: parts[0] ?? '', offset: 0 }];
  for (let index = 1; index < parts.length; index += 2) {
    fragments.push({ symbol: parts[index] ?? '', text: parts[index + 1] ?? '', offset: index });
  }
  return fragments.filter((part) => part.symbol || part.text);
}

export function findSongs<T extends { title: string; writer: string; chart: string }>(
  songs: T[],
  query: string,
) {
  return songs.flatMap((song) => {
    const snippet = query
      ? song.chart
          .split('\n')
          .map(lyrics)
          .find((line) => !line.startsWith('# ') && line.toLowerCase().includes(query))
      : undefined;
    return snippet ||
      song.title.toLowerCase().includes(query) ||
      song.writer.toLowerCase().includes(query)
      ? [{ song, snippet: snippet ?? song.writer }]
      : [];
  });
}
