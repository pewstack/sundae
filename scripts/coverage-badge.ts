/**
 * Renders the coverage badge the README points at.
 *
 * Reads the line coverage Vitest writes to `coverage/coverage-summary.json`
 * and emits a self-contained SVG, so the badge depends on no third-party
 * service. CI publishes the result to the `badges` branch.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';

const SUMMARY_PATH = 'coverage/coverage-summary.json';
const OUTPUT_PATH = 'coverage/coverage.svg';

const LABEL = 'coverage';
// Average glyph advance of 11px DejaVu Sans, the font the badge renders in.
const CHARACTER_WIDTH = 6.2;
const SIDE_PADDING = 10;

const LOW_COVERAGE_COLOR = '#e05d44';
const COVERAGE_COLORS = [
  { minimum: 90, color: '#4c1' },
  { minimum: 80, color: '#97ca00' },
  { minimum: 70, color: '#a4a61d' },
  { minimum: 60, color: '#dfb317' },
  { minimum: 50, color: '#fe7d37' },
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/**
 * Reads the total line coverage percentage from a Vitest JSON summary.
 *
 * @param path - Path to the `json-summary` report.
 * @returns The percentage of covered lines across every project.
 * @throws {TypeError} When the report holds no total line coverage.
 */
const readLinePercentage = (path: string) => {
  const summary: unknown = JSON.parse(readFileSync(path, 'utf-8'));
  const total = isRecord(summary) ? summary.total : undefined;
  const lines = isRecord(total) ? total.lines : undefined;
  const percentage = isRecord(lines) ? lines.pct : undefined;

  if (typeof percentage !== 'number') {
    throw new TypeError(
      `${path} holds no total line coverage. Run the tests with --coverage first.`,
    );
  }

  return percentage;
};

/**
 * Picks the badge colour for a coverage percentage.
 *
 * @param percentage - Covered lines, from 0 to 100.
 * @returns The hex colour of the badge's right half.
 */
const colorFor = (percentage: number) =>
  COVERAGE_COLORS.find((step) => percentage >= step.minimum)?.color ?? LOW_COVERAGE_COLOR;

/**
 * Measures how wide a badge section renders, text plus padding on both sides.
 *
 * @param text - The text the section holds.
 * @returns The section width in pixels.
 */
const widthOf = (text: string) => Math.round(text.length * CHARACTER_WIDTH) + SIDE_PADDING * 2;

/**
 * Renders a two-part flat badge.
 *
 * @param options - The badge's left-hand label, right-hand value and value colour.
 * @returns A standalone SVG document.
 */
const renderBadge = (options: { label: string; value: string; color: string }) => {
  const labelWidth = widthOf(options.label);
  const valueWidth = widthOf(options.value);
  const width = labelWidth + valueWidth;
  const description = `${options.label}: ${options.value}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${description}">
  <title>${description}</title>
  <linearGradient id="shade" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1" />
    <stop offset="1" stop-opacity=".1" />
  </linearGradient>
  <clipPath id="rounded">
    <rect width="${width}" height="20" rx="3" fill="#fff" />
  </clipPath>
  <g clip-path="url(#rounded)">
    <rect width="${labelWidth}" height="20" fill="#555" />
    <rect x="${labelWidth}" width="${valueWidth}" height="20" fill="${options.color}" />
    <rect width="${width}" height="20" fill="url(#shade)" />
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,DejaVu Sans,Geneva,sans-serif" font-size="11">
    <text x="${labelWidth / 2}" y="15" fill="#010101" fill-opacity=".3">${options.label}</text>
    <text x="${labelWidth / 2}" y="14">${options.label}</text>
    <text x="${labelWidth + valueWidth / 2}" y="15" fill="#010101" fill-opacity=".3">${options.value}</text>
    <text x="${labelWidth + valueWidth / 2}" y="14">${options.value}</text>
  </g>
</svg>
`;
};

const percentage = readLinePercentage(SUMMARY_PATH);
const value = `${percentage.toFixed(1)}%`;

writeFileSync(OUTPUT_PATH, renderBadge({ label: LABEL, value, color: colorFor(percentage) }));
process.stdout.write(`Wrote ${OUTPUT_PATH} at ${value} line coverage\n`);
