// The type is decided by the file's own bytes. The browser-supplied type and extension are not trusted.
const SIGNATURES: { mime: string; ext: string; match: (b: Buffer) => boolean }[] = [
  { mime: "application/pdf", ext: "pdf", match: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/png", ext: "png", match: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/jpeg", ext: "jpg", match: (b) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  {
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "docx",
    match: (b) => b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])) && b.includes("word/"),
  },
];

export function inspectFile(bytes: Buffer, name: string): { mime: string; ext: string } | null {
  const known = SIGNATURES.find((s) => s.match(bytes));
  if (known) return known;
  if (/\.txt$/i.test(name) && !bytes.includes(0)) {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return { mime: "text/plain; charset=utf-8", ext: "txt" };
    } catch {
      return null;
    }
  }
  return null;
}
