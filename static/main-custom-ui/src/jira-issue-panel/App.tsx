import { useCallback, useEffect, useState } from 'react';
import { events, invoke } from '@forge/bridge';
import type {
  Finding,
  IssueIntelligencePayload,
  ResolverResponse,
} from '../../../../shared/contracts';
import { formatScoringVersion } from './format-scoring-version';
import './styles.css';

const SEVERITY_ORDER: Record<Finding['severity'], number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
};

function badgeClass(value: string): string {
  return `vq-badge vq-badge-${value.toLowerCase()}`;
}

function App() {
  const [data, setData] = useState<IssueIntelligencePayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadIntelligence = useCallback(async (selectedPageId?: string) => {
    setError(null);
    if (selectedPageId) {
      setAnalyzing(true);
    } else {
      setLoading(true);
    }

    try {
      const response = await invoke<ResolverResponse<IssueIntelligencePayload>>(
        'getIssueIntelligence',
        selectedPageId ? { selectedPageId } : {}
      );
      if (!response || typeof response !== 'object' || !('success' in response)) {
        setError('Unexpected response from VANTIQ backend.');
        return;
      }
      if (!response.success) {
        setError(`${response.error.message} (${response.error.code})`);
        return;
      }
      setData(response.data);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to analyze Jira issue.';
      setError(message);
    } finally {
      setLoading(false);
      setAnalyzing(false);
    }
  }, []);

  useEffect(() => {
    void loadIntelligence();

    const subscriptionPromise = events.on('JIRA_ISSUE_CHANGED', () => {
      void loadIntelligence();
    });

    return () => {
      void subscriptionPromise
        .then((subscription) => subscription.unsubscribe())
        .catch(() => {
          // Ignore unsubscribe errors during unmount.
        });
    };
  }, [loadIntelligence]);

  if (loading && !data) {
    return (
      <main className="vq-panel" aria-busy="true">
        <p className="vq-brand">VANTIQ Issue Intelligence</p>
        <p className="vq-summary">Analyzing issue context and specifications...</p>
      </main>
    );
  }

  if (error && !data) {
    return (
      <main className="vq-panel">
        <p className="vq-brand">VANTIQ Issue Intelligence</p>
        <p className="vq-alert" role="alert">
          {error}
        </p>
        <button
          type="button"
          className="vq-btn"
          onClick={() => void loadIntelligence()}
        >
          Retry Analysis
        </button>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="vq-panel">
        <p className="vq-brand">VANTIQ Issue Intelligence</p>
        <p className="vq-summary">No analysis data available.</p>
      </main>
    );
  }

  const { issue, readiness, candidates, selectedSpecification, limitations } = data;
  const classification = readiness.classification ?? 'UNKNOWN';
  const advisories = readiness.advisories ?? [];
  const sortedFindings = [...readiness.findings].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );
  const criticalFindings = sortedFindings.filter((f) => f.severity === 'CRITICAL');
  const needsSelection = !selectedSpecification && candidates.length > 0;

  return (
    <main className="vq-panel" aria-busy={analyzing || loading}>
      <header className="vq-header">
        <div className="vq-title-group">
          <p className="vq-brand">VANTIQ Issue Intelligence</p>
          <h1 className="vq-issue-key">{issue.key}</h1>
          {issue.summary ? <p className="vq-summary">{issue.summary}</p> : null}
          <div className="vq-meta-row">
            {issue.status ? <span className="vq-chip">{issue.status}</span> : null}
            {issue.priority ? <span className="vq-chip">{issue.priority}</span> : null}
          </div>
        </div>
        <button
          type="button"
          className="vq-btn"
          disabled={analyzing || loading}
          onClick={() => void loadIntelligence(selectedSpecification?.pageId)}
          aria-label="Refresh issue readiness analysis"
        >
          {analyzing ? 'Analyzing…' : 'Refresh'}
        </button>
      </header>

      {error ? (
        <p className="vq-alert" role="alert">
          {error}
        </p>
      ) : null}

      {criticalFindings.length > 0 ? (
        <section className="vq-critical-banner" role="alert" aria-label="Critical findings">
          <strong>
            {criticalFindings.length} critical finding{criticalFindings.length > 1 ? 's' : ''} detected.
          </strong>{' '}
          Critical blockers prevent a READY classification.
        </section>
      ) : null}

      <section className="vq-card" aria-label="Readiness overview">
        <div className="vq-score-row">
          <div>
            <div className="vq-score-value">
              {readiness.score !== null ? `${readiness.score}/100` : 'UNKNOWN'}
            </div>
            <div className="vq-score-meta">
              Status: {readiness.status} · Coverage: {readiness.coverage ?? 0}% (
              {readiness.assessedWeight ?? 0}/100 weight) ·{' '}
              {formatScoringVersion(readiness.scoringVersion)}
            </div>
          </div>
          <span className={badgeClass(classification)}>{classification}</span>
        </div>
        {selectedSpecification ? (
          <p className="vq-score-meta">
            Specification ({selectedSpecification.source}):{' '}
            {selectedSpecification.url ? (
              <a
                className="vq-link"
                href={selectedSpecification.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {selectedSpecification.title ?? selectedSpecification.pageId}
              </a>
            ) : (
              selectedSpecification.title ?? selectedSpecification.pageId
            )}
          </p>
        ) : null}
      </section>

      {advisories.length > 0 ? (
        <section
          className="vq-card"
          aria-label="Security review advisories"
          role="status"
        >
          <h2 className="vq-section-title">
            Security review required ({advisories.length})
          </h2>
          <ul className="vq-list">
            {advisories.map((advisory) => (
              <li key={advisory.code} className="vq-finding-item">
                <div className="vq-finding-header">
                  <span className="vq-finding-title">{advisory.title}</span>
                  <span className={badgeClass('INFO')}>Advisory</span>
                </div>
                <p className="vq-finding-text">{advisory.description}</p>
                <p className="vq-finding-text">
                  <strong>Action:</strong> {advisory.recommendation}
                </p>
                {advisory.evidence.map((ev, idx) => (
                  <p
                    key={`${advisory.code}-ev-${idx}`}
                    className="vq-finding-text"
                  >
                    <strong>{ev.source} evidence:</strong> {ev.excerpt ?? ev.title}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {needsSelection ? (
        <section className="vq-card" aria-label="Select specification">
          <h2 className="vq-section-title">
            Select Specification ({candidates.length} candidate{candidates.length > 1 ? 's' : ''})
          </h2>
          <ul className="vq-list">
            {candidates.map((cand) => (
              <li key={cand.pageId}>
                <button
                  type="button"
                  className="vq-candidate-btn"
                  disabled={analyzing}
                  onClick={() => void loadIntelligence(cand.pageId)}
                >
                  <div className="vq-candidate-title">
                    {cand.title}{' '}
                    <span className={badgeClass(cand.relevance)}>{cand.relevance}</span>
                  </div>
                  <div className="vq-candidate-meta">
                    {cand.source} · ID {cand.pageId}
                    {cand.spaceKey ? ` · ${cand.spaceKey}` : ''} — {cand.rationale}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {readiness.breakdown && readiness.breakdown.length > 0 ? (
        <section className="vq-card" aria-label="Category breakdown">
          <h2 className="vq-section-title">Category Breakdown</h2>
          <ul className="vq-list">
            {readiness.breakdown.map((item) => (
              <li key={item.category} className="vq-breakdown-item">
                <div>
                  <div className="vq-breakdown-name">{item.category}</div>
                  <div className="vq-breakdown-desc">{item.explanation}</div>
                </div>
                <div className="vq-breakdown-right">
                  <span className={badgeClass(item.assessment)}>{item.assessment}</span>
                  <span className="vq-points">
                    {item.earnedPoints !== null
                      ? `${item.earnedPoints}/${item.weight} pts`
                      : `—/${item.weight} pts`}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {sortedFindings.length > 0 ? (
        <section className="vq-card" aria-label="Findings and evidence">
          <h2 className="vq-section-title">Findings ({sortedFindings.length})</h2>
          <ul className="vq-list">
            {sortedFindings.map((finding) => (
              <li key={finding.id} className="vq-finding-item">
                <div className="vq-finding-header">
                  <span className="vq-finding-title">{finding.title}</span>
                  <span className={badgeClass(finding.severity)}>{finding.severity}</span>
                </div>
                <p className="vq-finding-text">{finding.description}</p>
                {finding.recommendation ? (
                  <p className="vq-finding-text">
                    <strong>Action:</strong> {finding.recommendation}
                  </p>
                ) : null}
                {finding.evidence.length > 0 ? (
                  <details className="vq-evidence-details">
                    <summary>Evidence ({finding.evidence.length})</summary>
                    {finding.evidence.map((ev, idx) => (
                      <div key={`${finding.id}-ev-${idx}`} className="vq-evidence-item">
                        <strong>{ev.source}</strong> ·{' '}
                        {ev.url ? (
                          <a
                            className="vq-link"
                            href={ev.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {ev.title}
                          </a>
                        ) : (
                          ev.title
                        )}{' '}
                        ({ev.id})
                        {ev.excerpt ? <p className="vq-finding-text">{ev.excerpt}</p> : null}
                      </div>
                    ))}
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {limitations.length > 0 ? (
        <section className="vq-card" aria-label="Analysis limitations">
          <h2 className="vq-section-title">Limitations</h2>
          <ul className="vq-list">
            {limitations.map((lim, idx) => (
              <li key={`lim-${idx}`} className="vq-finding-text">
                • {lim}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

export default App;
