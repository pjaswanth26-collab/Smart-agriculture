import React, { useEffect, useState } from 'react'

function List({ items, empty = 'Undetermined from these photos.' }) {
  if (!items?.length) return <p>{empty}</p>
  return <ul className="list-disc space-y-1 pl-5">{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
}

function Section({ title, children }) {
  return (
    <section className="space-y-2 rounded-xl border border-stone-200 p-4 dark:border-zinc-700">
      <h3 className="font-semibold">{title}</h3>
      <div className="space-y-2 text-sm text-stone-600 dark:text-zinc-300">{children}</div>
    </section>
  )
}

export default function PlantReportDetails({ report, reportId }) {
  const [speaking, setSpeaking] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  useEffect(() => () => window.speechSynthesis?.cancel(), [report])
  const sections = report?.sections
  if (!sections) return null
  const identity = sections.A_identification || {}
  const health = sections.B_health_assessment || {}
  const evidence = sections.I_evidence_and_uncertainty || {}
  const treatment = sections.F_treatment_guidance || {}
  const followup = sections.H_recovery_monitoring?.instructions
  const groups = [
    ['Possible diseases', health.findings?.diseases],
    ['Possible pests', health.findings?.pests],
    ['Possible nutrient deficiencies', health.findings?.nutrients],
  ]

  function download() {
    const blob = new Blob([JSON.stringify({ ...report, report_id: reportId }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `plant-report-${reportId || 'agronexa'}.json`
    anchor.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function readAloud() {
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    setVoiceError('')
    const language = report.language || 'en-IN'
    const voices = window.speechSynthesis.getVoices()
    const voice = voices.find(item => item.lang.toLowerCase() === language.toLowerCase())
      || voices.find(item => item.lang.split('-')[0] === language.split('-')[0])
    if (!voice && language !== 'en-IN') {
      setVoiceError('There is no matching voice for this report language. The written report remains available.')
      return
    }
    const concerns = groups.flatMap(([label, findings]) =>
      findings?.length ? [`${label}: ${findings.map(item => item.name).join(', ')}.`] : [])
    const text = [
      identity.common_name, identity.scientific_name, health.summary || health.status,
      ...concerns, ...(sections.D_immediate_actions || []), followup, evidence.uncertainty_note,
    ].filter(Boolean).join(' ')
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = language
    if (voice) utterance.voice = voice
    utterance.onend = utterance.onerror = () => setSpeaking(false)
    setSpeaking(true)
    window.speechSynthesis.speak(utterance)
  }

  return (
    <div className="space-y-3 text-stone-800 dark:text-zinc-100">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{identity.common_name || 'Unidentified plant'}</h2>
          <p className="text-sm italic text-stone-600 dark:text-zinc-300">{identity.scientific_name || 'Scientific name undetermined'}</p>
          <p className="text-sm">Family: {identity.family || 'Undetermined'} · Identification: {identity.certainty || 'Legacy report'}</p>
          {report.images_checked != null && <p className="text-sm">{report.images_checked} checked · {report.images_analyzed} assessed by vision</p>}
        </div>
        <div className="no-print flex gap-2 text-sm">
          <button type="button" className="rounded-lg border border-stone-400 px-3 py-2 dark:border-zinc-500" onClick={download}>Export report</button>
          {window.speechSynthesis && window.SpeechSynthesisUtterance && (
            <button type="button" className="rounded-lg border border-stone-400 px-3 py-2 dark:border-zinc-500" onClick={readAloud}>
              {speaking ? 'Stop reading' : 'Read summary aloud'}
            </button>
          )}
        </div>
      </div>
      {voiceError && <p role="status" className="text-sm">{voiceError}</p>}
      <Section title="Health and visible symptoms">
        <p>{health.status}</p>
        {health.summary && health.summary !== health.status && <p>{health.summary}</p>}
        <List items={health.visible_abnormalities} empty="No supported observations to list." />
      </Section>
      {groups.map(([title, findings], index) => (
        <Section key={title} title={title}>
          {findings?.length ? findings.map((item, i) => (
            <p key={i}><strong>{item.name}</strong> · {item.certainty} certainty · {item.severity} severity. {item.evidence}</p>
          )) : <p>{index === 0 && !health.findings ? health.possible_disease : 'Undetermined from these photos.'}</p>}
        </Section>
      ))}
      <Section title="Alternative explanations"><List items={health.alternative_diagnoses} /></Section>
      <Section title="What to do today"><List items={sections.D_immediate_actions} /></Section>
      <Section title="Treatment options">
        <List items={treatment.organic_and_biological} />
        <p>{treatment.chemical_safety_note}</p>
      </Section>
      <Section title="Precautions and prevention"><List items={sections.E_precautions_and_prevention} /></Section>
      {Object.keys(sections.G_cultivation_guide || {}).length > 0 && (
        <Section title="Crop care reference">
          <List items={Object.entries(sections.G_cultivation_guide).map(([key, value]) =>
            `${key.replaceAll('_', ' ')}: ${Array.isArray(value) ? value.join(', ') : value}`)} />
        </Section>
      )}
      <Section title="Follow-up"><p>{followup}</p></Section>
      <Section title="Analysis limits and related sources">
        <p>{report.model_used}</p>
        <p>{report.analysis_mode?.fallback_reason}</p>
        {evidence.limitations ? <List items={evidence.limitations} /> : <p>{evidence.uncertainty_note}</p>}
        {evidence.local_leaf_screening && <p>{evidence.local_leaf_screening.label} · {evidence.local_leaf_screening.limit}</p>}
        <List
          items={report.rag_references?.map(ref => `${ref.title} · ${ref.source} · ${ref.source_date}`)}
          empty="No matching local references."
        />
        {report.rag_references?.length > 0 && <p>Local reference matches provide background for field checks. A match does not verify a finding.</p>}
      </Section>
    </div>
  )
}
