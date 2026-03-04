'use client';

import { useMemo, useState } from 'react';
import { buildDevigResult, parseLabelsInput, parseOddsInput, type DevigOutput } from '../lib/devig';
import { fetchStructuredPinnacleMarkets, type StructuredMarket, type StructuredPinnacleResponse } from '../lib/pinnacle';

const EXAMPLE_ODDS = '3.333 1.321';
const EXAMPLE_LABELS = 'home,away';
const EXAMPLE_MATCHUP_ID = '1624386045';

export default function Page() {
  const [oddsText, setOddsText] = useState(EXAMPLE_ODDS);
  const [labelsText, setLabelsText] = useState(EXAMPLE_LABELS);
  const [precision, setPrecision] = useState(6);
  const [result, setResult] = useState<DevigOutput | null>(null);
  const [error, setError] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const [matchupIdText, setMatchupIdText] = useState(EXAMPLE_MATCHUP_ID);
  const [marketsData, setMarketsData] = useState<StructuredPinnacleResponse | null>(null);
  const [marketsError, setMarketsError] = useState('');
  const [loadingMarkets, setLoadingMarkets] = useState(false);
  const [marketsCopied, setMarketsCopied] = useState(false);

  const resultJson = useMemo(() => (result ? JSON.stringify(result, null, 2) : ''), [result]);
  const marketsJson = useMemo(() => (marketsData ? JSON.stringify(marketsData, null, 2) : ''), [marketsData]);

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

  const onFetchMarkets = async () => {
    try {
      const id = Number(matchupIdText.trim());
      if (!Number.isFinite(id) || id <= 0) {
        throw new Error('matchupId must be a positive number');
      }
      setLoadingMarkets(true);
      const out = await fetchStructuredPinnacleMarkets(id, precision);
      setMarketsData(out);
      setMarketsError('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to fetch Pinnacle markets';
      setMarketsError(msg);
      setMarketsData(null);
    } finally {
      setLoadingMarkets(false);
    }
  };

  const onCopyMarkets = async () => {
    if (!marketsJson) return;
    await navigator.clipboard.writeText(marketsJson);
    setMarketsCopied(true);
    window.setTimeout(() => setMarketsCopied(false), 1200);
  };

  return (
    <main className="page">
      <section className="panel hero">
        <h1>Devig Probability Toolkit</h1>
        <p>Manual odds calculator + Pinnacle matchup market parser with one-click fair probability output.</p>
      </section>

      <section className="panel form">
        <h2>Manual Calculator</h2>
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
            <h2>Manual Result</h2>
            <button className="ghost" onClick={onCopy}>{copied ? 'Copied' : 'Copy JSON'}</button>
          </div>

          <p>
            overround: <strong>{result.input.overround}</strong>
          </p>

          <ModelTable title="Shin" rows={result.shin.rows} sumProb={result.shin.sum_prob} />
          <ModelTable title="Power" rows={result.power.rows} sumProb={result.power.sum_prob} />

          <pre>{resultJson}</pre>
        </section>
      ) : null}

      <section className="panel form">
        <h2>Pinnacle Matchup Markets</h2>
        <p className="muted">Input a Pinnacle matchupId to fetch related straight markets and compute devig probabilities per market.</p>
        <label>
          Matchup ID
          <input
            value={matchupIdText}
            onChange={(e) => setMatchupIdText(e.target.value)}
            placeholder="e.g. 1624386045"
          />
        </label>

        <div className="actions">
          <button onClick={onFetchMarkets} disabled={loadingMarkets}>{loadingMarkets ? 'Loading...' : 'Fetch & Compute'}</button>
          <button
            className="ghost"
            onClick={() => {
              setMatchupIdText(EXAMPLE_MATCHUP_ID);
              setMarketsError('');
            }}
          >
            Example
          </button>
          <button
            className="ghost"
            onClick={() => {
              setMatchupIdText('');
              setMarketsData(null);
              setMarketsError('');
            }}
          >
            Clear
          </button>
        </div>

        {marketsError ? <p className="error">{marketsError}</p> : null}
      </section>

      {marketsData ? (
        <section className="panel result">
          <div className="result-head">
            <h2>Structured Markets</h2>
            <button className="ghost" onClick={onCopyMarkets}>{marketsCopied ? 'Copied' : 'Copy JSON'}</button>
          </div>

          <div className="chips">
            <span className="chip">total: {marketsData.counts.total}</span>
            <span className="chip">main: {marketsData.counts.main}</span>
            <span className="chip">related: {marketsData.counts.related}</span>
            <span className="chip">special: {marketsData.counts.special}</span>
          </div>

          <div className="market-list">
            {marketsData.markets.map((market) => (
              <details key={market.id}>
                <summary>
                  <span className={`badge badge-${market.scope}`}>{market.scope}</span>
                  <span>{market.title}</span>
                  <span className="meta">P{market.period} · {market.type} · {market.key}</span>
                </summary>
                <MarketTable market={market} />
              </details>
            ))}
          </div>

          <details>
            <summary>Formula notes</summary>
            <ul>
              <li>American -&gt; decimal: {`+x => 1 + x/100,  -x => 1 + 100/x_abs`}</li>
              <li>Raw implied probability: q = 1 / odds</li>
              <li>Shin: estimate insider parameter z then normalize</li>
              <li>Power: solve k from sum(q^k)=1</li>
            </ul>
          </details>

          <pre>{marketsJson}</pre>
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

function MarketTable({ market }: { market: StructuredMarket }) {
  return (
    <div className="model">
      <p className="sum">overround = {market.overround}</p>
      <table>
        <thead>
          <tr>
            <th>Outcome</th>
            <th>American</th>
            <th>Decimal</th>
            <th>Shin p</th>
            <th>Power p</th>
          </tr>
        </thead>
        <tbody>
          {market.outcomes.map((row) => (
            <tr key={`${market.id}-${row.label}`}>
              <td>{row.label}</td>
              <td>{row.american}</td>
              <td>{row.decimal}</td>
              <td>{row.shin_prob}</td>
              <td>{row.power_prob}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
