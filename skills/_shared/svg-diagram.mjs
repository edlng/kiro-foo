#!/usr/bin/env node
// Lay out a small box-and-arrow diagram on a grid and write it as a standalone SVG.
// Usage: node svg-diagram.mjs <spec.json> <out.svg>
//
// Spec:
// {
//   "title": "optional heading",
//   "caption": "optional one-line note under the diagram",
//   "boxes": [{ "id": "a", "title": "Caller", "detail": "execute()", "row": 0, "col": 0, "color": "blue" }],
//   "arrows": [{ "from": "a", "to": "b", "label": "calls", "dashed": false }]
// }
// Every box gets the same size, so columns and rows line up. Arrows run between box edges.
import { readFileSync, writeFileSync } from 'node:fs';

const PALETTE = {
  blue: ['#e8f0fe', '#4a78c2'],
  yellow: ['#fdf6e3', '#b58900'],
  green: ['#e9f7ee', '#3c9a5f'],
  red: ['#fdecea', '#c0504d'],
  gray: ['#f1f3f5', '#6c757d'],
  purple: ['#f3ecfb', '#7b5ea7'],
};
const TITLE_SIZE = 16;
const DETAIL_SIZE = 14;
const LABEL_SIZE = 13;
const MARGIN = 40;
const PAD_X = 24;
const ROW_GAP = 90;
const HEAD_GAP = 2;

function fail(message) {
  console.error(`svg-diagram: ${message}`);
  process.exit(1);
}

// Rough width for a sans-serif label. It overestimates so text never touches a box edge.
function textWidth(text, size, bold = false) {
  return text.length * size * (bold ? 0.62 : 0.58);
}

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

const [specPath, outPath] = process.argv.slice(2);
if (!specPath || !outPath) fail('usage: node svg-diagram.mjs <spec.json> <out.svg>');

let spec;
try {
  spec = JSON.parse(readFileSync(specPath, 'utf8'));
} catch (error) {
  fail(`cannot read ${specPath}: ${error.message}`);
}

const boxes = spec.boxes ?? [];
const arrows = spec.arrows ?? [];
if (boxes.length === 0) fail('spec needs at least one box');

const byId = new Map();
const cells = new Set();
for (const box of boxes) {
  if (!box.id || !box.title) fail(`each box needs an id and a title: ${JSON.stringify(box)}`);
  if (byId.has(box.id)) fail(`duplicate box id "${box.id}"`);
  if (!Number.isInteger(box.row) || !Number.isInteger(box.col) || box.row < 0 || box.col < 0) {
    fail(`box "${box.id}" needs integer row and col of 0 or more`);
  }
  const cell = `${box.row},${box.col}`;
  if (cells.has(cell)) fail(`two boxes share row ${box.row}, col ${box.col}`);
  if (box.color && !PALETTE[box.color]) {
    fail(`box "${box.id}" color must be one of: ${Object.keys(PALETTE).join(', ')}`);
  }
  cells.add(cell);
  byId.set(box.id, box);
}
for (const arrow of arrows) {
  if (!byId.has(arrow.from) || !byId.has(arrow.to)) {
    fail(`arrow ${arrow.from} -> ${arrow.to} names a box that does not exist`);
  }
  if (arrow.from === arrow.to) fail(`arrow on "${arrow.from}" points to itself`);
}

const hasDetail = boxes.some((box) => box.detail);
const boxWidth = Math.ceil(Math.max(150, ...boxes.map((box) => Math.max(
  textWidth(box.title, TITLE_SIZE, true),
  textWidth(box.detail ?? '', DETAIL_SIZE),
) + 2 * PAD_X)));
const boxHeight = hasDetail ? 76 : 52;
// Widen the column gap so a label on a horizontal arrow fits between the boxes.
const horizontalLabels = arrows
  .filter((arrow) => byId.get(arrow.from).row === byId.get(arrow.to).row)
  .map((arrow) => textWidth(arrow.label ?? '', LABEL_SIZE));
const colGap = Math.ceil(Math.max(90, ...horizontalLabels.map((width) => width + 30)));
const titleHeight = spec.title ? 44 : 0;
const captionHeight = spec.caption ? 50 : 0;
const rows = Math.max(...boxes.map((box) => box.row)) + 1;
const cols = Math.max(...boxes.map((box) => box.col)) + 1;
const width = Math.max(
  2 * MARGIN + cols * boxWidth + (cols - 1) * colGap,
  spec.caption ? textWidth(spec.caption, LABEL_SIZE) + 2 * MARGIN : 0,
  spec.title ? textWidth(spec.title, 18, true) + 2 * MARGIN : 0,
);
const height = MARGIN + titleHeight + rows * boxHeight + (rows - 1) * ROW_GAP + captionHeight + MARGIN;

function origin(box) {
  return {
    x: MARGIN + box.col * (boxWidth + colGap),
    y: MARGIN + titleHeight + box.row * (boxHeight + ROW_GAP),
  };
}

// Returns the polyline points and the label anchor for one arrow.
function route(arrow) {
  const from = byId.get(arrow.from);
  const to = byId.get(arrow.to);
  const f = origin(from);
  const t = origin(to);

  if (from.row === to.row) {
    const dir = to.col > from.col ? 1 : -1;
    const y = f.y + boxHeight / 2;
    const x1 = dir > 0 ? f.x + boxWidth : f.x;
    const x2 = (dir > 0 ? t.x : t.x + boxWidth) - dir * HEAD_GAP;
    return { points: [[x1, y], [x2, y]], label: [(x1 + x2) / 2, y - 8, 'middle'] };
  }

  const dir = to.row > from.row ? 1 : -1;
  const y1 = dir > 0 ? f.y + boxHeight : f.y;
  const y2 = (dir > 0 ? t.y : t.y + boxHeight) - dir * HEAD_GAP;
  const fx = f.x + boxWidth / 2;
  const tx = t.x + boxWidth / 2;
  if (from.col === to.col) {
    return { points: [[fx, y1], [tx, y2]], label: [fx + 10, (y1 + y2) / 2 + 4, 'start'] };
  }
  // Elbow: leave the box vertically, cross in the row gap, then enter the target vertically.
  const midY = dir > 0 ? f.y + boxHeight + ROW_GAP / 2 : f.y - ROW_GAP / 2;
  return {
    points: [[fx, y1], [fx, midY], [tx, midY], [tx, y2]],
    label: [(fx + tx) / 2, midY - 8, 'middle'],
  };
}

const parts = [];
parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="-apple-system, Helvetica, Arial, sans-serif">`);
parts.push('  <defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#444"/></marker></defs>');
parts.push(`  <rect width="${width}" height="${height}" fill="#ffffff"/>`);
if (spec.title) {
  parts.push(`  <text x="${width / 2}" y="${MARGIN + 18}" text-anchor="middle" font-size="18" font-weight="600" fill="#222">${escapeXml(spec.title)}</text>`);
}

for (const box of boxes) {
  const { x, y } = origin(box);
  const [fill, stroke] = PALETTE[box.color ?? 'gray'];
  const cx = x + boxWidth / 2;
  parts.push(`  <rect x="${x}" y="${y}" width="${boxWidth}" height="${boxHeight}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);
  if (box.detail) {
    parts.push(`  <text x="${cx}" y="${y + 32}" text-anchor="middle" font-size="${TITLE_SIZE}" font-weight="600" fill="#222">${escapeXml(box.title)}</text>`);
    parts.push(`  <text x="${cx}" y="${y + 56}" text-anchor="middle" font-size="${DETAIL_SIZE}" fill="#333">${escapeXml(box.detail)}</text>`);
  } else {
    parts.push(`  <text x="${cx}" y="${y + boxHeight / 2 + 6}" text-anchor="middle" font-size="${TITLE_SIZE}" font-weight="600" fill="#222">${escapeXml(box.title)}</text>`);
  }
}

for (const arrow of arrows) {
  const { points, label } = route(arrow);
  const dash = arrow.dashed ? ' stroke-dasharray="6 5"' : '';
  parts.push(`  <polyline points="${points.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#444" stroke-width="2"${dash} marker-end="url(#arrow)"/>`);
  if (arrow.label) {
    const [lx, ly, anchor] = label;
    parts.push(`  <text x="${lx}" y="${ly}" text-anchor="${anchor}" font-size="${LABEL_SIZE}" fill="#555">${escapeXml(arrow.label)}</text>`);
  }
}

if (spec.caption) {
  parts.push(`  <text x="${width / 2}" y="${height - MARGIN + 6}" text-anchor="middle" font-size="${LABEL_SIZE}" fill="#666">${escapeXml(spec.caption)}</text>`);
}
parts.push('</svg>');

writeFileSync(outPath, `${parts.join('\n')}\n`);
console.log(outPath);
