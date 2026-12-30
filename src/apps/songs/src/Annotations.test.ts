import { describe, expect, it } from 'vitest';
import { applyAnnotation, maxStrokePoints, pagePoint } from './Annotations';
import type { AnnotationEdit } from './Annotations';
import { chartSections, transposeChart } from './Chart';
import { annotationEditSchema } from './validations';

const edit: AnnotationEdit = {
  chart: { revisionId: crypto.randomUUID() },
  id: crypto.randomUUID(),
  previous: null,
  token: crypto.randomUUID(),
  mark: { kind: 'note', color: 'blue', section: 2, text: 'Cut off' },
};

describe(applyAnnotation, () => {
  it('distinguishes a repeated chorus across transposition and isolates other revisions', () => {
    const chart = '# Intro\n[G]Intro\n{soc}\n[C]Sing\n{eoc}\n{chorus}';
    const sections = chartSections(transposeChart(chart, { from: 'G', to: 'A' }));

    expect(sections[2]).toMatchObject({ position: 2, lines: ['[D]Sing'] });

    const first = applyAnnotation([], edit);
    const copy = applyAnnotation(first, { ...edit, chart: { revisionId: 'other' } });
    const updated = applyAnnotation(copy, { ...edit, token: 'new' });

    expect(updated.map((item) => item.token)).toStrictEqual(['new', edit.token]);
    expect(applyAnnotation(updated, { ...edit, mark: null })).toStrictEqual([copy[1]]);
    expect(first[0]?.token).toBe(edit.token);
  });
});

describe(pagePoint, () => {
  it('keeps the same point through zoom, scroll and resizing', () => {
    expect(
      pagePoint({ clientX: 85, clientY: 220 }, { left: 10, top: 20, width: 300, height: 400 }),
    ).toStrictEqual([2500, 5000]);
    expect(
      pagePoint({ clientX: 100, clientY: 170 }, { left: -50, top: -230, width: 600, height: 800 }),
    ).toStrictEqual([2500, 5000]);
  });

  it('clips strokes at the page edges', () => {
    expect(
      pagePoint({ clientX: -2, clientY: 501 }, { left: 10, top: 20, width: 300, height: 400 }),
    ).toStrictEqual([0, 10_000]);
  });
});

describe('Annotation edits', () => {
  const stroke = {
    kind: 'pen',
    color: 'amber',
    page: 1,
    attachmentId: crypto.randomUUID(),
    points: [
      [0, 1],
      [1, 2],
    ],
  };

  it('accepts page strokes and rejects out-of-range points, invalid pages and oversized paths', () => {
    expect(annotationEditSchema.safeParse({ ...edit, mark: stroke }).success).toBeTruthy();

    for (const change of [
      { page: 0 },
      {
        points: [
          [1, 0],
          [1, 10_001],
        ],
      },
      { points: Array.from({ length: maxStrokePoints + 1 }, () => [0, 1]) },
    ]) {
      expect(
        annotationEditSchema.safeParse({ ...edit, mark: { ...stroke, ...change } }).success,
      ).toBeFalsy();
    }
  });

  it('rejects empty notes, malformed text and injected ownership', () => {
    expect(annotationEditSchema.safeParse(edit).success).toBeTruthy();

    for (const text of [' ', '\0', '\uD800', 'a'.repeat(501)]) {
      expect(
        annotationEditSchema.safeParse({ ...edit, mark: { ...edit.mark, text } }).success,
      ).toBeFalsy();
    }

    expect(annotationEditSchema.safeParse({ ...edit, userId: 'other' }).success).toBeFalsy();
  });
});
