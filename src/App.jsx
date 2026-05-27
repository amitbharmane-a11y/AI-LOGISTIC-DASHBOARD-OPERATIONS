import { useMemo, useState } from 'react'
import Papa from 'papaparse'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'
import { SUMMARY_LENGTHS, SUMMARY_TYPES } from './lib/summaryConfig'
import { exportSummaryToPdf, exportSummaryToWord } from './lib/exportReport'

const SAMPLE_DATA = [
  {
    shipmentId: 'SHP-1001',
    vendorName: 'North Freight',
    status: 'Delayed',
    delayDays: 5,
    slaMet: 'No',
    rfqDays: 4,
    pipelineStage: 'Negotiation',
    responseDays: 16,
    docsExpiryDays: 10,
  },
  {
    shipmentId: 'SHP-1002',
    vendorName: 'Alpha Movers',
    status: 'On-Time',
    delayDays: 0,
    slaMet: 'Yes',
    rfqDays: 2,
    pipelineStage: 'Contract',
    responseDays: 3,
    docsExpiryDays: 45,
  },
  {
    shipmentId: 'SHP-1003',
    vendorName: 'Blue Ocean',
    status: 'Delayed',
    delayDays: 2,
    slaMet: 'No',
    rfqDays: 5,
    pipelineStage: 'Screening',
    responseDays: 8,
    docsExpiryDays: 12,
  },
  {
    shipmentId: 'SHP-1004',
    vendorName: 'North Freight',
    status: 'Critical',
    delayDays: 7,
    slaMet: 'No',
    rfqDays: 6,
    pipelineStage: 'Contract',
    responseDays: 20,
    docsExpiryDays: 6,
  },
  {
    shipmentId: 'SHP-1005',
    vendorName: 'Prime Link',
    status: 'On-Time',
    delayDays: 0,
    slaMet: 'Yes',
    rfqDays: 3,
    pipelineStage: 'Awarded',
    responseDays: 4,
    docsExpiryDays: 90,
  },
]

const COMPLIANCE_COLORS = ['#0ea5e9', '#22c55e', '#f59e0b']

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const normalizeRow = (row, index) => {
  const shipmentId = row.shipmentId || row.shipment_id || row.id || `ROW-${index + 1}`
  const vendorName = row.vendorName || row.vendor || row.vendor_name || 'Unknown Vendor'
  const status = (row.status || 'On-Time').trim()
  const pipelineStage = row.pipelineStage || row.pipeline_stage || 'Screening'
  const slaMet = (row.slaMet || row.sla || 'No').toString().trim()

  return {
    shipmentId,
    vendorName,
    status,
    delayDays: toNumber(row.delayDays ?? row.delay_days),
    slaMet,
    rfqDays: toNumber(row.rfqDays ?? row.rfq_days),
    pipelineStage,
    responseDays: toNumber(row.responseDays ?? row.response_days),
    docsExpiryDays: toNumber(row.docsExpiryDays ?? row.docs_expiry_days, 999),
  }
}

const classifyAttention = (shipment) => {
  if (shipment.status.toLowerCase() === 'critical' || shipment.delayDays > 3) return 'Critical'
  if (shipment.status.toLowerCase() === 'delayed' || shipment.delayDays > 0) return 'Warning'
  return 'Normal'
}

function App() {
  const [shipments, setShipments] = useState(SAMPLE_DATA)
  const [fileName, setFileName] = useState('sample dataset')
  const [error, setError] = useState('')
  const [aiSummary, setAiSummary] = useState('')
  const [aiStatus, setAiStatus] = useState('idle')
  const [aiError, setAiError] = useState('')
  const [summaryType, setSummaryType] = useState('executive')
  const [summaryLength, setSummaryLength] = useState('brief')
  const [customPrompt, setCustomPrompt] = useState('')
  const [showFullReport, setShowFullReport] = useState(false)
  const [lastReportTitle, setLastReportTitle] = useState('Logistics_AI_Report')

  const toBulletLines = (text) =>
    text
      .split('\n')
      .map((line) => line.replace(/^[-*•]\s*/, '').trim())
      .filter(Boolean)

  const dashboard = useMemo(() => {
    const total = shipments.length
    const uniqueVendors = new Set(shipments.map((row) => row.vendorName)).size
    const delayed = shipments.filter((row) => row.delayDays > 0 || row.status.toLowerCase() === 'delayed')
    const critical = shipments.filter(
      (row) => row.delayDays > 3 || row.status.toLowerCase() === 'critical',
    )
    const slaYesCount = shipments.filter((row) => row.slaMet.toLowerCase() === 'yes').length
    const slaCompliance = total ? Math.round((slaYesCount / total) * 100) : 0
    const rfqAvgTime = total
      ? (shipments.reduce((sum, row) => sum + row.rfqDays, 0) / total).toFixed(1)
      : '0.0'

    const byStage = shipments.reduce((acc, row) => {
      acc[row.pipelineStage] = (acc[row.pipelineStage] ?? 0) + 1
      return acc
    }, {})

    const vendorPipeline = Object.entries(byStage).map(([name, value]) => ({ name, value }))

    const compliancePie = [
      { name: 'SLA Met', value: slaYesCount },
      { name: 'SLA Missed', value: total - slaYesCount },
      { name: 'Delayed > 3 days', value: critical.length },
    ]

    const vendorRisk = Object.values(
      shipments.reduce((acc, row) => {
        const key = row.vendorName
        if (!acc[key]) {
          acc[key] = { vendor: key, noResponse14d: 0, expiringDocs: 0 }
        }
        if (row.responseDays >= 14) acc[key].noResponse14d += 1
        if (row.docsExpiryDays <= 14) acc[key].expiringDocs += 1
        return acc
      }, {}),
    )

    const attentionTable = shipments
      .map((row) => ({
        ...row,
        attentionLevel: classifyAttention(row),
      }))
      .filter((row) => row.attentionLevel !== 'Normal')
      .slice(0, 8)

    const fallbackSummary = [
      `Dataset includes ${total} shipments across ${uniqueVendors} active vendors.`,
      `${delayed.length} shipments are delayed and ${critical.length} are now critical (delay > 3 days).`,
      `SLA compliance is ${slaCompliance}% with average RFQ turnaround at ${rfqAvgTime} days.`,
      vendorRisk.some((vendor) => vendor.noResponse14d > 0)
        ? `Vendor risk detected: ${vendorRisk.filter((v) => v.noResponse14d > 0).length} vendors have no response for 14+ days.`
        : 'No high vendor response-time risk detected in the current snapshot.',
    ].join(' ')

    return {
      kpis: { total, uniqueVendors, delayed: delayed.length, critical: critical.length, slaCompliance, rfqAvgTime },
      vendorPipeline,
      compliancePie,
      vendorRisk,
      attentionTable,
      fallbackSummary,
    }
  }, [shipments])

  const hasGroqKey = Boolean(import.meta.env.VITE_GROQ_API_KEY)

  const buildDashboardPayload = () => ({
    dataSource: fileName,
    kpis: dashboard.kpis,
    vendorPipeline: dashboard.vendorPipeline,
    complianceBreakdown: dashboard.compliancePie,
    vendorRisk: dashboard.vendorRisk,
    attentionShipments: dashboard.attentionTable,
    shipments: shipments.map((row) => ({
      shipmentId: row.shipmentId,
      vendorName: row.vendorName,
      status: row.status,
      delayDays: row.delayDays,
      slaMet: row.slaMet,
      rfqDays: row.rfqDays,
      pipelineStage: row.pipelineStage,
      responseDays: row.responseDays,
      docsExpiryDays: row.docsExpiryDays,
      attentionLevel: classifyAttention(row),
    })),
  })

  const filterPayloadForSummary = (payload, chartFocus) => {
    const filtered = { dataSource: payload.dataSource }
    chartFocus.forEach((key) => {
      if (payload[key] !== undefined) {
        filtered[key] = payload[key]
      }
    })
    return filtered
  }

  const activeSummaryConfig = SUMMARY_TYPES[summaryType]
  const activeLengthConfig = SUMMARY_LENGTHS[summaryLength]
  const isExtendedSummary = summaryLength === 'extended'
  const reportMeta = {
    summaryType: activeSummaryConfig?.label,
    dataSource: fileName,
    generatedAt: new Date().toLocaleString(),
  }

  const applyPromptTemplate = () => {
    setCustomPrompt(activeSummaryConfig.defaultScript)
  }

  const generateAiSummary = async () => {
    const apiKey = import.meta.env.VITE_GROQ_API_KEY
    const baseUrl =
      import.meta.env.VITE_GROQ_BASE_URL ||
      (import.meta.env.DEV ? '/api/groq' : 'https://api.groq.com/openai/v1')
    const model = import.meta.env.VITE_GROQ_MODEL || 'llama-3.3-70b-versatile'

    setAiError('')
    setShowFullReport(false)

    if (!apiKey) {
      setAiStatus('fallback')
      setAiSummary(dashboard.fallbackSummary)
      setAiError('Missing VITE_GROQ_API_KEY in project .env file.')
      return
    }

    const userScript =
      customPrompt.trim() || activeSummaryConfig.defaultScript
    const fullPayload = buildDashboardPayload()
    const focusedPayload = filterPayloadForSummary(
      fullPayload,
      activeSummaryConfig.chartFocus,
    )

    setAiStatus('loading')
    setLastReportTitle(`${activeSummaryConfig.label.replace(/\s+/g, '_')}`)

    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          max_tokens: activeLengthConfig.maxTokens,
          messages: [
            {
              role: 'system',
              content: [
                'You are an AI logistics analyst that learns from dashboard metrics and chart data.',
                'Use ONLY the JSON provided. Follow the user script/instruction exactly.',
                activeLengthConfig.instruction,
              ].join(' '),
            },
            {
              role: 'user',
              content: [
                `SCRIPT / INSTRUCTION:\n${userScript}`,
                `SUMMARY TYPE: ${activeSummaryConfig.label}`,
                `CHART FOCUS: ${activeSummaryConfig.chartFocus.join(', ')}`,
                `DASHBOARD JSON:\n${JSON.stringify(focusedPayload, null, 2)}`,
              ].join('\n\n'),
            },
          ],
        }),
      })

      if (!response.ok) {
        const errBody = await response.text()
        throw new Error(`Groq API failed (${response.status}): ${errBody.slice(0, 120)}`)
      }

      const result = await response.json()
      const content = result?.choices?.[0]?.message?.content?.trim()
      if (!content) {
        throw new Error('No summary text returned')
      }

      setAiSummary(content)
      setAiStatus('live')
      if (isExtendedSummary || content.length > 700) {
        setShowFullReport(true)
      }
    } catch (err) {
      setAiStatus('fallback')
      setAiSummary(dashboard.fallbackSummary)
      setAiError(err instanceof Error ? err.message : 'AI request failed, showing fallback summary.')
    }
  }

  const handleExportWord = () => {
    exportSummaryToWord(lastReportTitle, aiSummary, reportMeta)
  }

  const handleExportPdf = () => {
    exportSummaryToPdf(lastReportTitle, aiSummary, reportMeta)
  }

  const handleFileUpload = (event) => {
    const file = event.target.files?.[0]
    if (!file) return

    setError('')
    setFileName(file.name)

    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length) {
          setError('CSV parsed with errors. Check headers and values.')
          return
        }

        const normalized = results.data.map(normalizeRow).filter((row) => row.shipmentId)
        if (!normalized.length) {
          setError('No rows found in CSV. Please upload a valid file.')
          return
        }

        setShipments(normalized)
      },
      error: () => {
        setError('Unable to read this file. Upload a valid CSV.')
      },
    })
  }

  return (
    <main className="dashboard">
      <header className="header">
        <div>
          <p className="eyebrow">React Dashboard UI</p>
          <h1>Logistics Command Center</h1>
          <p className="subtext">
            Upload CSV data to refresh KPI metrics, charts, shipment risk flags, and AI-style executive insights.
          </p>
        </div>

        <div className="upload-panel">
          <label htmlFor="csv-upload" className="upload-label">
            Upload CSV
          </label>
          <input id="csv-upload" type="file" accept=".csv" onChange={handleFileUpload} />
          <p className="small-text">Current source: {fileName}</p>
          {error ? <p className="error">{error}</p> : null}
        </div>
      </header>

      <section className="kpi-grid">
        <article className="card kpi">
          <h3>Active Vendors</h3>
          <p>{dashboard.kpis.uniqueVendors}</p>
        </article>
        <article className="card kpi">
          <h3>SLA Compliance</h3>
          <p>{dashboard.kpis.slaCompliance}%</p>
        </article>
        <article className="card kpi">
          <h3>RFQ Avg Time</h3>
          <p>{dashboard.kpis.rfqAvgTime} days</p>
        </article>
        <article className="card kpi">
          <h3>Delayed Shipments</h3>
          <p>{dashboard.kpis.delayed}</p>
        </article>
        <article className="card kpi danger">
          <h3>Critical Alerts</h3>
          <p>{dashboard.kpis.critical}</p>
        </article>
      </section>

      <section className="content-grid">
        <article className="card chart">
          <h3>Vendor Pipeline</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={dashboard.vendorPipeline}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Bar dataKey="value" fill="#3b82f6" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </article>

        <article className="card chart">
          <h3>Compliance Pie</h3>
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie data={dashboard.compliancePie} cx="50%" cy="50%" outerRadius={95} dataKey="value" label>
                {dashboard.compliancePie.map((entry, index) => (
                  <Cell key={entry.name} fill={COMPLIANCE_COLORS[index % COMPLIANCE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </article>

        <article className="card table">
          <h3>Vendor Risk AI</h3>
          <table>
            <thead>
              <tr>
                <th>Vendor</th>
                <th>No Response 14d</th>
                <th>Expiring Docs</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.vendorRisk.map((row) => (
                <tr key={row.vendor}>
                  <td>{row.vendor}</td>
                  <td>{row.noResponse14d}</td>
                  <td>{row.expiringDocs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </section>

      <section className="content-grid">
        <article className="card table">
          <h3>Attention Table</h3>
          <table>
            <thead>
              <tr>
                <th>Shipment</th>
                <th>Vendor</th>
                <th>Delay Days</th>
                <th>Status</th>
                <th>Attention</th>
              </tr>
            </thead>
            <tbody>
              {dashboard.attentionTable.map((row) => (
                <tr key={row.shipmentId}>
                  <td>{row.shipmentId}</td>
                  <td>{row.vendorName}</td>
                  <td>{row.delayDays}</td>
                  <td>{row.status}</td>
                  <td>
                    <span className={`badge ${row.attentionLevel.toLowerCase()}`}>{row.attentionLevel}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
      </section>

      <section className="ai-panel card">
        <h3>AI Learn Dashboard — Summary Generator</h3>
        <p className="small-text">
          AI reads live KPI, bar chart, pie chart, vendor risk, and shipment data. Use a script prompt like
          &quot;Produce the vendor risk report&quot;.
        </p>

        <div className="ai-controls">
          <label className="field">
            Summary type (chart-based)
            <select value={summaryType} onChange={(e) => setSummaryType(e.target.value)}>
              {Object.entries(SUMMARY_TYPES).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Output length
            <select value={summaryLength} onChange={(e) => setSummaryLength(e.target.value)}>
              {Object.entries(SUMMARY_LENGTHS).map(([key, cfg]) => (
                <option key={key} value={key}>
                  {cfg.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field prompt-field">
          AI script / prompt
          <textarea
            rows={4}
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder={activeSummaryConfig.defaultScript}
          />
        </label>

        <div className="ai-actions">
          <button type="button" className="ai-button secondary" onClick={applyPromptTemplate}>
            Load template for selected type
          </button>
          <button
            type="button"
            className="ai-button"
            onClick={generateAiSummary}
            disabled={aiStatus === 'loading'}
          >
            {aiStatus === 'loading' ? 'Generating...' : 'Generate AI Summary'}
          </button>
        </div>

        <div className="summary-preview">
          {aiSummary || aiStatus === 'fallback' ? (
            isExtendedSummary ? (
              <pre className="summary-extended">{aiSummary || dashboard.fallbackSummary}</pre>
            ) : (
              <ul className="summary-list">
                {toBulletLines(aiSummary || dashboard.fallbackSummary).map((line, idx) => (
                  <li key={`${line}-${idx}`}>{line}</li>
                ))}
              </ul>
            )
          ) : (
            <p className="small-text">
              Select summary type, edit the script if needed, then click Generate. Extended reports open in full view
              and can be exported.
            </p>
          )}
        </div>

        {(aiSummary && (isExtendedSummary || aiSummary.length > 500)) && (
          <div className="export-row">
            <p className="small-text">Dashboard space limited — export full report:</p>
            <button type="button" className="ai-button secondary" onClick={() => setShowFullReport(true)}>
              View full report
            </button>
            <button type="button" className="ai-button secondary" onClick={handleExportWord}>
              Download Word (.doc)
            </button>
            <button type="button" className="ai-button secondary" onClick={handleExportPdf}>
              Download PDF
            </button>
          </div>
        )}

        <p className="small-text">
          AI mode:{' '}
          {!hasGroqKey
            ? 'Rule-based fallback (no Groq key)'
            : aiStatus === 'live'
              ? `Live Groq (${import.meta.env.VITE_GROQ_MODEL || 'llama-3.3-70b-versatile'})`
              : aiStatus === 'loading'
                ? 'Generating with Groq...'
                : 'Ready'}
        </p>
        {aiError ? <p className="error">{aiError}</p> : null}
      </section>

      {showFullReport && aiSummary && (
        <div className="report-modal" role="dialog" aria-modal="true">
          <div className="report-modal-content card">
            <div className="report-modal-header">
              <h3>{activeSummaryConfig.label}</h3>
              <button type="button" className="ai-button secondary" onClick={() => setShowFullReport(false)}>
                Close
              </button>
            </div>
            <pre className="report-full-text">{aiSummary}</pre>
            <div className="export-row">
              <button type="button" className="ai-button secondary" onClick={handleExportWord}>
                Download Word (.doc)
              </button>
              <button type="button" className="ai-button secondary" onClick={handleExportPdf}>
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

export default App
