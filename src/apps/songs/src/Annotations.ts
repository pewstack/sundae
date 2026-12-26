import type { ChartTarget } from './contracts';

export const maxNoteLength = 500;
export const maxStrokePoints = 1024;
export const maxAnnotations = 200;
export const colors = ['amber', 'blue', 'red'] as const;
export type Ink = (typeof colors)[number];

// Coordinates are ten-thousandths of the displayed PDF page, independent of screen pixels.
export type Point = [number, number];
export type PageMark = { attachmentId: string; page: number; color: Ink } & (
  | { kind: 'text'; point: Point; text: string }
  | { kind: 'pen' | 'highlight'; points: Point[] }
);
export type Note = { kind: 'note'; section: number | null; text: string; color: Ink };
export type Mark = Note | PageMark;

export type Annotation = { revisionId: string; id: string; token: string; mark: Mark };
export type AnnotationEdit = {
  chart: ChartTarget;
  id: string;
  previous: string | null;
  token: string;
  mark: Mark | null;
};

export function applyAnnotation(items: Annotation[], edit: AnnotationEdit) {
  const { chart, id, mark, token } = edit;
  const { revisionId } = chart;
  const matches = (item: Annotation) => item.id === id && item.revisionId === revisionId;
  if (!mark) {
    return items.filter((item) => !matches(item));
  }
  const next = { revisionId, id, token, mark };
  return items.some(matches)
    ? items.map((item) => (matches(item) ? next : item))
    : [...items, next];
}

export function clamp(value: number) {
  return Math.round(Math.max(0, Math.min(10_000, value)));
}

export function pagePoint(
  pointer: { clientX: number; clientY: number },
  page: { left: number; top: number; width: number; height: number },
): Point {
  return [
    clamp(((pointer.clientX - page.left) / page.width) * 10_000),
    clamp(((pointer.clientY - page.top) / page.height) * 10_000),
  ];
}
