import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import type {
  DeliveryRadarPayload,
  Finding,
  ResolverResponse,
} from '../../../../shared/contracts';
import {
  deriveDeliveryChartData,
  type AssignmentChartData,
  type CompletionChartData,
} from './chart-data';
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

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatCount(value: unknown): string {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? String(value)
    : '—';
}

function SprintCompletionChart({ data }: { data: CompletionChartData }) {
  if (data.kind !== 'ready') {
    return (
      <p className="vq-chart-empty" role="status">
        {data.kind === 'empty'
          ? 'No sprint issues to chart yet.'
          : 'Completion chart data is unavailable or inconsistent.'}
      </p>
    );
  }

  return (
    <div className="vq-chart-content">
      <div className="vq-donut-wrap">
        <svg
          className="vq-donut-svg"
          viewBox="0 0 100 100"
          role="img"
          aria-label={`Sprint completion: ${data.completed} done, ${data.remaining} remaining, ${data.percentage}% complete.`}
        >
          <circle className="vq-donut-track" cx="50" cy="50" r="40" pathLength="100" />
          <circle
            className="vq-donut-complete"
            cx="50"
            cy="50"
            r="40"
            pathLength="100"
            strokeDasharray={`${data.completedShare} 100`}
            transform="rotate(-90 50 50)"
          />
        </svg>
        <div className="vq-donut-center" aria-hidden="true">
          <strong>{data.percentage}%</strong>
          <span>complete</span>
        </div>
      </div>
      <ul className="vq-chart-legend" aria-label="Completion issue counts">
        <li>
          <span className="vq-chart-key vq-chart-key-done" aria-hidden="true" />
          <span>Done</span>
          <strong>{data.completed}</strong>
        </li>
        <li>
          <span className="vq-chart-key vq-chart-key-remaining" aria-hidden="true" />
          <span>Remaining</span>
          <strong>{data.remaining}</strong>
        </li>
      </ul>
    </div>
  );
}

function IssueAssignmentChart({ data }: { data: AssignmentChartData }) {
  if (data.kind !== 'ready') {
    return (
      <p className="vq-chart-empty" role="status">
        {data.kind === 'empty'
          ? 'No incomplete issues to chart.'
          : 'Assignment chart data is unavailable or inconsistent.'}
      </p>
    );
  }

  const rows = [
    {
      label: 'Assigned',
      count: data.assigned,
      share: data.assignedShare,
      className: 'vq-assignment-fill-assigned',
    },
    {
      label: 'Unassigned',
      count: data.unassigned,
      share: data.unassignedShare,
      className: 'vq-assignment-fill-unassigned',
    },
  ];

  return (
    <div className="vq-assignment-chart">
      {rows.map((row) => (
        <div className="vq-assignment-row" key={row.label}>
          <div className="vq-assignment-label">
            <span>{row.label}</span>
            <strong>{row.count}</strong>
          </div>
          <div
            className="vq-assignment-track"
            role="progressbar"
            aria-label={`${row.label} incomplete issues`}
            aria-valuemin={0}
            aria-valuemax={data.total}
            aria-valuenow={row.count}
          >
            <span
              className={`vq-assignment-fill ${row.className}`}
              style={{ width: `${row.share}%` }}
              aria-hidden="true"
            />
          </div>
        </div>
      ))}
      <p className="vq-chart-caption">
        Incomplete issues only, matching the Unassigned Incomplete metric.
      </p>
    </div>
  );
}

function App() {
  const [data, setData] = useState<DeliveryRadarPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadRadar = useCallback(
    async (options?: { boardId?: string; sprintId?: string }) => {
      setError(null);
      if (data) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const response = await invoke<ResolverResponse<DeliveryRadarPayload>>(
          'getDeliveryRadar',
          options ?? {}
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
          err instanceof Error ? err.message : 'Failed to load Delivery Radar.';
        setError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [data]
  );

  useEffect(() => {
    void loadRadar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading && !data) {
    return (
      <main className="vq-radar" aria-busy="true">
        <div className="vq-radar-container">
          <p className="vq-brand">VANTIQ Delivery Radar</p>
          <p className="vq-subtitle">Loading project boards and active sprint health...</p>
        </div>
      </main>
    );
  }

  if (error && !data) {
    return (
      <main className="vq-radar">
        <div className="vq-radar-container">
          <p className="vq-brand">VANTIQ Delivery Radar</p>
          <p className="vq-alert" role="alert">
            {error}
          </p>
          <button type="button" className="vq-btn" onClick={() => void loadRadar()}>
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="vq-radar">
        <div className="vq-radar-container">
          <p className="vq-brand">VANTIQ Delivery Radar</p>
          <p className="vq-subtitle">No delivery data available.</p>
        </div>
      </main>
    );
  }

  const delivery = data.delivery;
  const classification = delivery?.classification ?? 'UNKNOWN';
  const metrics = delivery?.metrics ?? null;
  const chartData = deriveDeliveryChartData(metrics);
  const sprint = delivery?.sprint ?? null;
  const sortedFindings = [...(delivery?.findings ?? [])].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );

  const startFormatted = sprint ? formatDate(sprint.startDate) : null;
  const endFormatted = sprint ? formatDate(sprint.endDate) : null;

  return (
    <main className="vq-radar" aria-busy={refreshing}>
      <div className="vq-radar-container">
        <header className="vq-header">
          <div>
            <p className="vq-brand">VANTIQ Delivery Radar</p>
            <h1 className="vq-title">Project {data.projectKey}</h1>
            {sprint ? (
              <p className="vq-subtitle">
                Sprint: {sprint.name} ({sprint.state})
                {startFormatted && endFormatted
                  ? ` · ${startFormatted} – ${endFormatted}`
                  : ''}
                {sprint.daysRemaining !== null
                  ? ` · ${sprint.daysRemaining} day${sprint.daysRemaining === 1 ? '' : 's'} remaining`
                  : ''}
              </p>
            ) : null}
          </div>

          <div className="vq-controls">
            {data.boards.length > 0 ? (
              <select
                aria-label="Select Scrum board"
                className="vq-select"
                value={data.selectedBoardId ?? ''}
                disabled={refreshing}
                onChange={(e) => {
                  const boardId = e.target.value;
                  if (boardId) void loadRadar({ boardId });
                }}
              >
                {!data.selectedBoardId ? (
                  <option value="">Select board…</option>
                ) : null}
                {data.boards.map((board) => (
                  <option key={board.id} value={board.id}>
                    {board.name}
                  </option>
                ))}
              </select>
            ) : null}

            {data.sprints.length > 0 ? (
              <select
                aria-label="Select active sprint"
                className="vq-select"
                value={data.selectedSprintId ?? ''}
                disabled={refreshing}
                onChange={(e) => {
                  const sprintId = e.target.value;
                  if (sprintId && data.selectedBoardId) {
                    void loadRadar({ boardId: data.selectedBoardId, sprintId });
                  }
                }}
              >
                {!data.selectedSprintId ? (
                  <option value="">Select sprint…</option>
                ) : null}
                {data.sprints.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              className="vq-btn"
              disabled={refreshing}
              onClick={() =>
                void loadRadar({
                  boardId: data.selectedBoardId ?? undefined,
                  sprintId: data.selectedSprintId ?? undefined,
                })
              }
            >
              {refreshing ? 'Refreshing…' : 'Refresh'}
            </button>
          </div>
        </header>

        {error ? (
          <p className="vq-alert" role="alert">
            {error}
          </p>
        ) : null}

        <section className="vq-card" aria-label="Delivery status">
          <div className="vq-status-row">
            <div>
              <h2 className="vq-section-title">Delivery Classification</h2>
              <p className="vq-subtitle">
                Analysis status: {delivery?.status ?? data.state}
              </p>
            </div>
            <span className={badgeClass(classification)}>{classification}</span>
          </div>
        </section>

        {metrics ? (
          <section className="vq-metrics-grid" aria-label="Sprint delivery metrics">
            <div className="vq-metric-box">
              <p className="vq-metric-label">Completion</p>
              <p className="vq-metric-value">
                {typeof metrics.completionRate === 'number' &&
                Number.isInteger(metrics.completionRate) &&
                metrics.completionRate >= 0 &&
                metrics.completionRate <= 100
                  ? `${metrics.completionRate}%`
                  : 'Not assessed'}
              </p>
              <p className="vq-metric-sub">
                {formatCount(metrics.completedIssues)}/{formatCount(metrics.totalIssues)} done ·{' '}
                {formatCount(metrics.incompleteIssues)} remaining
              </p>
            </div>
            <div className="vq-metric-box">
              <p className="vq-metric-label">Blocked Issues</p>
              <p className="vq-metric-value">{formatCount(metrics.blockedCount)}</p>
              <p className="vq-metric-sub">Unresolved blocker links</p>
            </div>
            <div className="vq-metric-box">
              <p className="vq-metric-label">Overdue Incomplete</p>
              <p className="vq-metric-value">{formatCount(metrics.overdueCount)}</p>
              <p className="vq-metric-sub">Past due date</p>
            </div>
            <div className="vq-metric-box">
              <p className="vq-metric-label">Unassigned Incomplete</p>
              <p className="vq-metric-value">{formatCount(metrics.unassignedCount)}</p>
              <p className="vq-metric-sub">Needs owner</p>
            </div>
          </section>
        ) : null}

        <section className="vq-charts-grid" aria-label="Sprint charts">
          <article className="vq-card vq-chart-card">
            <div className="vq-chart-heading">
              <h2 className="vq-section-title">Sprint Completion</h2>
              <p className="vq-chart-caption">Done versus remaining issues</p>
            </div>
            <SprintCompletionChart data={chartData.completion} />
          </article>
          <article className="vq-card vq-chart-card">
            <div className="vq-chart-heading">
              <h2 className="vq-section-title">Issue Assignment</h2>
              <p className="vq-chart-caption">Assigned versus unassigned work</p>
            </div>
            <IssueAssignmentChart data={chartData.assignment} />
          </article>
        </section>

        {sortedFindings.length > 0 ? (
          <section className="vq-card" aria-label="Delivery risks">
            <h2 className="vq-section-title">
              Delivery Risks ({sortedFindings.length})
            </h2>
            <ul className="vq-list">
              {sortedFindings.map((finding) => (
                <li key={finding.id} className="vq-finding-item">
                  <div className="vq-finding-header">
                    <span className="vq-finding-title">{finding.title}</span>
                    <span className={badgeClass(finding.severity)}>
                      {finding.severity}
                    </span>
                  </div>
                  <p className="vq-finding-text">{finding.description}</p>
                  {finding.recommendation ? (
                    <p className="vq-finding-text">
                      <strong>Action:</strong> {finding.recommendation}
                    </p>
                  ) : null}
                  {finding.evidence.length > 0 ? (
                    <div className="vq-issue-chips">
                      {finding.evidence.map((ev) => (
                        <a
                          key={`${finding.id}-${ev.id}`}
                          className="vq-issue-link"
                          href={`/browse/${encodeURIComponent(ev.id)}`}
                          target="_top"
                        >
                          {ev.id}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {data.limitations.length > 0 ? (
          <section className="vq-card" aria-label="Data limitations">
            <h2 className="vq-section-title">Limitations &amp; Notes</h2>
            <ul className="vq-list">
              {data.limitations.map((lim, idx) => (
                <li key={`lim-${idx}`} className="vq-finding-text">
                  • {lim}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}

export default App;
