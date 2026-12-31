export const humanize = (code) => {
  const words = String(code).replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The label with this id, or the code in plain words when there is none. */
export const codeLabel = (intl, id, code) => intl.messages?.[id] ?? humanize(code);

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += c; i += 1; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; } else if (c === '\n') {
      rows.push([...row, cell]); row = []; cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

const written = (value) => (/[",\r\n]/.test(value) ? `"${String(value).replace(/"/g, '""')}"` : value);

/**
 * A report's CSV with words instead of codes. heading(code) gives a column's title, or null to leave the column out;
 * cell(code, value) gives the text of a filled cell.
 */
export function labelCsv(text, heading, cell = (code, value) => value) {
  const [codes = [], ...rows] = parseCsv(text);
  const titles = codes.map(heading);
  const kept = codes.map((_, i) => i).filter((i) => titles[i] !== null);
  return [
    kept.map((i) => titles[i]),
    ...rows.map((row) => kept.map((i) => (row[i] ? cell(codes[i], row[i]) : ''))),
  ].map((row) => row.map(written).join(',')).join('\r\n');
}

export function downloadCsv(text, name) {
  const link = document.createElement('a');
  // The mark at the start makes Excel read accents, dashes and arrows correctly.
  link.href = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
