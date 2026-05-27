import { jsPDF } from 'jspdf'

const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export const exportSummaryToWord = (title, content, meta = {}) => {
  const safeTitle = title.replace(/</g, '')
  const generatedAt = meta.generatedAt || new Date().toLocaleString()
  const summaryType = meta.summaryType || 'Logistics Report'
  const dataSource = meta.dataSource || 'Dashboard'

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${safeTitle}</title></head>
<body style="font-family: Calibri, Arial, sans-serif; margin: 40px; color: #111;">
  <h1 style="color:#1e40af;">${safeTitle}</h1>
  <p><strong>Type:</strong> ${summaryType}</p>
  <p><strong>Data source:</strong> ${dataSource}</p>
  <p><strong>Generated:</strong> ${generatedAt}</p>
  <hr />
  <div style="white-space: pre-wrap; line-height: 1.5; font-size: 11pt;">${content
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\n/g, '<br/>')}</div>
</body>
</html>`

  const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
  downloadBlob(blob, `${safeTitle.replace(/\s+/g, '_')}.doc`)
}

export const exportSummaryToPdf = (title, content, meta = {}) => {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const margin = 48
  const pageWidth = doc.internal.pageSize.getWidth()
  const maxWidth = pageWidth - margin * 2
  let y = margin

  const addLine = (text, fontSize = 11, style = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(fontSize)
    const lines = doc.splitTextToSize(text, maxWidth)
    lines.forEach((line) => {
      if (y > doc.internal.pageSize.getHeight() - margin) {
        doc.addPage()
        y = margin
      }
      doc.text(line, margin, y)
      y += fontSize + 4
    })
  }

  addLine(title, 16, 'bold')
  y += 4
  addLine(`Type: ${meta.summaryType || 'Logistics Report'}`, 10)
  addLine(`Data source: ${meta.dataSource || 'Dashboard'}`, 10)
  addLine(`Generated: ${meta.generatedAt || new Date().toLocaleString()}`, 10)
  y += 8
  addLine(content, 10)

  doc.save(`${title.replace(/\s+/g, '_')}.pdf`)
}
