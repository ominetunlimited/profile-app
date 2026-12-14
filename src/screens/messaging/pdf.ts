/** A small PDF writer: one JPEG per page, sized to A4 width. */
export async function pagesToPdf(pages: { jpeg: Blob; width: number; height: number }[]) {
  const parts: (string | Uint8Array)[] = []
  const offsets: number[] = []
  let at = 0
  const push = (p: string | Uint8Array) => { parts.push(p); at += p.length }
  const object = (n: number, body: string) => { offsets[n] = at; push(`${n} 0 obj\n${body}\nendobj\n`) }
  push('%PDF-1.4\n')
  object(1, '<< /Type /Catalog /Pages 2 0 R >>')
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`)
  for (const [i, p] of pages.entries()) {
    const n = 3 + i * 3, w = 595, h = Math.round((595 * p.height) / p.width)
    const draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`
    const bytes = new Uint8Array(await p.jpeg.arrayBuffer())
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`)
    object(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`)
    offsets[n + 2] = at
    push(`${n + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`)
    push(bytes)
    push('\nendstream\nendobj\n')
  }
  const xref = at, count = 3 + pages.length * 3
  push(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
  return new File(parts as BlobPart[], `scan-${new Date().toISOString().slice(0, 10)}.pdf`, { type: 'application/pdf' })
}
