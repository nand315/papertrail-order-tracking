import { useCallback, useEffect, useState } from 'react';
import { fetchTodaysTen } from '../api';
import type { TodaysTenResponse } from '../types';

interface TodaysTenProps {
  onSelectOrder: (reference: string) => void;
  onTodayLoaded: (today: string) => void;
}

export function TodaysTen({ onSelectOrder, onTodayLoaded }: TodaysTenProps) {
  const [data, setData] = useState<TodaysTenResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchTodaysTen();
      setData(res);
      onTodayLoaded(res.today);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Today's 10.");
    } finally {
      setLoading(false);
    }
  }, [onTodayLoaded]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="card">
      <div className="detail-header">
        <h2>Today&apos;s 10</h2>
        {data && (
          <span className="muted">
            Showing top {data.items.length} of {data.totalOpen} open orders
          </span>
        )}
        <button className="btn btn-secondary" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {loading ? (
        <p className="muted">Loading prioritized list...</p>
      ) : !data || data.items.length === 0 ? (
        <p className="muted">No open orders to prioritize.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Ref</th>
                <th>Customer</th>
                <th>Stage</th>
                <th>Effective deadline</th>
                <th>Working days left</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr key={item.reference}>
                  <td>{item.rank}</td>
                  <td>
                    <button
                      className="btn-link"
                      onClick={() => onSelectOrder(item.reference)}
                    >
                      {item.reference}
                    </button>
                  </td>
                  <td>{item.customerName}</td>
                  <td>
                    <span
                      className={
                        item.stage === 'ON_HOLD'
                          ? 'badge badge-hold'
                          : 'badge badge-stage'
                      }
                    >
                      {item.stage}
                    </span>
                  </td>
                  <td>{item.effectiveDeadline}</td>
                  <td>
                    <span
                      className={
                        item.workingDaysLeft < 0
                          ? 'badge badge-late'
                          : item.workingDaysLeft <= 2
                            ? 'badge badge-at_risk'
                            : 'badge badge-on_track'
                      }
                    >
                      {item.workingDaysLeft}
                    </span>
                  </td>
                  <td>
                    {item.label && (
                      <span className="badge badge-flag">{item.label}</span>
                    )}{' '}
                    {item.reason}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
