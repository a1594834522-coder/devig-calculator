'use client';

import { useMemo, useState } from 'react';
import { buildDevigResult, parseLabelsInput, parseOddsInput, type DevigOutput } from '../lib/devig';

const EXAMPLE_ODDS = '3.333 1.321';
const EXAMPLE_LABELS = 'home,away';

export default function Page() {
  const [oddsText, setOddsText] = useState(EXAMPLE_ODDS);
  const [labelsText, setLabelsText] = useState(EXAMPLE_LABELS);
  const [precision, setPrecision] = useState(6);
  const [result, setResult] = useState<DevigOutput | null>(null);
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const resultJson = useMemo(() => (result ? JSON.stringify(result, null, 2) : ''), [result]);

  const onCalculate = () => {
    try {
      const odds = parseOddsInput(oddsText);
      const labels = parseLabelsInput(labelsText);
      const next = buildDevigResult({
        odds,
        labels: labels.length > 0 ? labels : undefined,
        precision
      });
      setResult(next);
      setError('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to calculate';
      setError(msg);
      setResult(null);
    }
  };

  const onCopy = async () => {
    if (!resultJson) return;
    await navigator.clipboard.writeText(resultJson);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <main className="page">
      <section className="panel hero">
        <h1>Devig Probability Calculator</h1>
        <p>Convert bookmaker odds into fair probabilities with Shin and Power models.</p>
      </section>

      <section className="panel form">
        <label>
          Odds input
          <textarea
            value={oddsText}
            onChange={(e) => setOddsText(e.target.value)}
            placeholder="e.g. 2.10, 3.40, 3.60"
            rows={3}
          />
        </label>

        <label>
          Labels (optional, comma separated)
          <input
            value={labelsText}
            onChange={(e) => setLabelsText(e.target.value)}
            placeholder="home,draw,away"
          />
        </label>

        <label>
          Precision
          <select value={precision} onChange={(e) => setPrecision(Number(e.target.value))}>
            <option value={4}>4</option>
            <option value={6}>6</option>
            <option value={8}>8</option>
          </select>
        </label>

        <div className="actions">
          <button onClick={onCalculate}>Calculate</button>
          <button
            className="ghost"
            onClick={() => {
              setOddsText('');
              setLabelsText('');
              setResult(null);
              setError('');
            }}
          >
            Clear
          </button>
          <button
            className="ghost"
            onClick={() => {
              setOddsText(EXAMPLE_ODDS);
              setLabelsText(EXAMPLE_LABELS);
              setError('');
            }}
          >
            Example
          </button>
        </div>

        {error ? <p className="error">{error}</p> : null}
      </section>

      {result ? (
        <section className="panel result">
          <div className="result-head">
            <h2>Result</h2>
            <button className="ghost" onClick={onCopy}>{copied ? 'Copied' : 'Copy JSON'}</button>
          </div>

          <p>
            overround: <strong>{result.input.overround}</strong>
          </p>

          <ModelTable title="Shin" rows={result.shin.rows} sumProb={result.shin.sum_prob} />
          <ModelTable title="Power" rows={result.power.rows} sumProb={result.power.sum_prob} />

          <details>
            <summary>Formula notes</summary>
            <ul>
              <li>Raw implied probability: q = 1 / odds</li>
              <li>Shin: estimate insider parameter z then normalize</li>
              <li>Power: solve k from sum(q^k)=1</li>
            </ul>
          </details>

          <pre>{resultJson}</pre>
        </section>
      ) : null}
    </main>
  );
}

function ModelTable({ title, rows, sumProb }: { title: string; rows: DevigOutput['shin']['rows']; sumProb: number }) {
  return (
    <div className="model">
      <h3>{title}</h3>
      <table>
        <thead>
          <tr>
            <th>Label</th>
            <th>Input odds</th>
            <th>Prob</th>
            <th>Fair odds</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${title}-${row.label}`}>
              <td>{row.label}</td>
              <td>{row.input_odds}</td>
              <td>{row.prob}</td>
              <td>{row.fair_odds}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="sum">sum_prob = {sumProb}</p>
    </div>
  );
}
