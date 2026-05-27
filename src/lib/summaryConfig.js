export const SUMMARY_TYPES = {
  executive: {
    label: 'Executive Summary (All KPIs)',
    chartFocus: ['kpis', 'vendorPipeline', 'complianceBreakdown', 'vendorRisk', 'attentionShipments'],
    defaultScript:
      'Produce an executive leadership briefing covering overall logistics health, risks, and priorities.',
  },
  vendorRisk: {
    label: 'Vendor Risk Report',
    chartFocus: ['vendorRisk', 'vendorPipeline', 'kpis'],
    defaultScript:
      'Produce the vendor risk report — highlight vendors with no response 14+ days, expiring docs, and pipeline exposure.',
  },
  vendorPipeline: {
    label: 'Vendor Pipeline — Bar Chart',
    chartFocus: ['vendorPipeline', 'kpis'],
    defaultScript:
      'Analyze the vendor pipeline bar chart: stage distribution, bottlenecks, and capacity implications.',
  },
  compliance: {
    label: 'SLA Compliance — Pie Chart',
    chartFocus: ['complianceBreakdown', 'kpis'],
    defaultScript:
      'Explain SLA compliance from the pie chart: met vs missed vs critical delays, with trend interpretation.',
  },
  shipmentMonitoring: {
    label: 'Shipment Monitoring Report',
    chartFocus: ['attentionShipments', 'shipments', 'kpis'],
    defaultScript:
      'Produce a shipment monitoring report: delayed shipments, critical alerts, and items needing immediate action.',
  },
}

export const SUMMARY_LENGTHS = {
  brief: {
    label: 'Brief (Dashboard bullets)',
    maxTokens: 600,
    instruction:
      'Return exactly 6 bullet points. Each bullet under 25 words. Use markdown bullet syntax with "- ".',
  },
  extended: {
    label: 'Extended (Full report)',
    maxTokens: 2200,
    instruction: `Return a full structured report with these sections:
## Executive Overview
## KPI Analysis
## Chart Insights (pipeline bar + compliance pie)
## Vendor Risk Findings
## Shipment Monitoring
## Recommended Actions (numbered list)
Use clear paragraphs and bullet lists where helpful.`,
  },
}
