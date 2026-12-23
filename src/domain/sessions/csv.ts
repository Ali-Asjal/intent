// A spreadsheet runs a cell that starts like a formula, so those are marked as text.
const formulaStart = /^[=+\-@\t\r]/;

function cell(value: string) {
  const safe = formulaStart.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = (rows: readonly (readonly string[])[]) =>
  rows.map((row) => row.map(cell).join(',')).join('\r\n');
