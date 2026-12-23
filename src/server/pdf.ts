import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

const INK = rgb(0.063, 0.094, 0.157), MUTED = rgb(0.28, 0.33, 0.4), LINE = rgb(0.85, 0.88, 0.92), BLUE = rgb(0.145, 0.388, 0.922);

/** The built-in PDF fonts cover Latin text only, so other scripts are replaced instead of crashing the download. */
function safe(font: PDFFont, text: string): string {
  return [...text].map((c) => { try { font.encodeText(c); return c; } catch { return "?"; } }).join("");
}

export type PdfDoc = { school: string; title: string; subtitle: string; facts: [string, string][]; table?: { headers: string[]; widths: number[]; rows: string[][] }; notes: string[] };

export async function renderPdf(doc: PdfDoc): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title);
  pdf.setProducer("EDUVANCE AI");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page: PDFPage = pdf.addPage([595, 842]);
  let y = 780;
  const left = 50, right = 545;
  const text = (value: string, x: number, size = 10, font = regular, color = INK) => page.drawText(safe(font, value), { x, y, size, font, color });
  const wrap = (value: string, width: number, size: number) => {
    const lines: string[] = []; let line = "";
    for (const word of safe(regular, value).split(/\s+/)) { const next = line ? `${line} ${word}` : word; if (regular.widthOfTextAtSize(next, size) > width && line) { lines.push(line); line = word; } else line = next; }
    return line ? [...lines, line] : lines;
  };
  const rule = () => page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 0.8, color: LINE });
  page.drawRectangle({ x: 0, y: 832, width: 595, height: 10, color: BLUE });
  text(doc.school, left, 11, bold, MUTED); y -= 30;
  text(doc.title, left, 20, bold); y -= 18;
  text(doc.subtitle, left, 10, regular, MUTED); y -= 26;
  rule(); y -= 22;
  for (let i = 0; i < doc.facts.length; i += 2) {
    doc.facts.slice(i, i + 2).forEach(([k, v], c) => { text(k, left + c * 250, 9, regular, MUTED); y -= 14; text(v, left + c * 250, 11, bold); y += 14; });
    y -= 36;
  }
  if (doc.table) {
    const { headers, widths, rows } = doc.table;
    const row = (cells: string[], font: PDFFont, color = INK) => {
      let x = left;
      const wrapped = cells.map((c, i) => wrap(c, widths[i] - 8, 10));
      wrapped.forEach((lines, i) => { lines.forEach((l, n) => page.drawText(l, { x, y: y - n * 13, size: 10, font, color })); x += widths[i]; });
      y -= Math.max(1, ...wrapped.map((l) => l.length)) * 13;
    };
    row(headers, bold, MUTED); y -= 2; rule(); y -= 17;
    for (const r of rows) { if (y < 110) { page = pdf.addPage([595, 842]); y = 780; } row(r, regular); y -= 1; rule(); y -= 17; }
  }
  y -= 8;
  for (const note of doc.notes) for (const l of wrap(note, right - left, 9)) { text(l, left, 9, regular, MUTED); y -= 13; }
  return new Uint8Array(await pdf.save());
}

export function pdfResponse(bytes: Uint8Array<ArrayBuffer>, name: string): Response {
  return new Response(bytes, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name.replace(/[^A-Za-z0-9._-]/g, "-")}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
