import { triggerBlobDownload } from "./save-pdf";

export type PeopleRow = { name: string; email: string; address: string };

function splitCsvLine(line: string) {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function looksLikeHeader(cells: string[]) {
  return cells.some((cell) => /^(name|email|e-mail|address|client|company|bill to)$/i.test(cell));
}

export function parsePeopleCsv(text: string): PeopleRow[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];
  const table = lines.map(splitCsvLine);
  const header = table[0].map((cell) => cell.trim().toLowerCase());
  const headed = looksLikeHeader(header);
  const rows = headed ? table.slice(1) : table;
  const nameAt = headed ? Math.max(0, header.findIndex((h) => /^(name|client|company|bill to)$/.test(h))) : 0;
  const emailAt = headed ? header.findIndex((h) => /e-?mail/.test(h)) : 1;
  const addressAt = headed ? header.findIndex((h) => /address|street/.test(h)) : 2;
  const seen = new Set<string>();
  const people: PeopleRow[] = [];
  for (const row of rows) {
    const name = (row[nameAt] || "").trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    people.push({
      name,
      email: (emailAt >= 0 ? row[emailAt] : "")?.trim() || "",
      address: (addressAt >= 0 ? row[addressAt] : "")?.trim() || "",
    });
  }
  return people;
}

export function downloadPeopleCsv(people: PeopleRow[]) {
  const text = [
    ["Name", "Email", "Address"],
    ...people.map((p) => [p.name, p.email, p.address]),
  ]
    .map((line) => line.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");
  triggerBlobDownload(new Blob([text], { type: "text/csv" }), "letterdue-people.csv");
}
