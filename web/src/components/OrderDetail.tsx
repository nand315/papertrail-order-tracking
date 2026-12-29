import { useCallback, useEffect, useState } from 'react';
import {
  advanceOrder,
  fetchOrderDetail,
  holdOrder,
  unholdOrder,
} from '../api';
import type { OrderDetailResponse } from '../types';

interface OrderDetailProps {
  reference: string;
  actorName: string;
  onActorNameChange: (name: string) => void;
  onBack: () => void;
  onTodayLoaded: (today: string) => void;
}

export function OrderDetail({
  reference,
  actorName,
  onActorNameChange,
  onBack,
  onTodayLoaded,
}: OrderDetailProps) {
  const [detail, setDetail] = useState<OrderDetailResponse | null>(null);
  const [holdReason, setHoldReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrderDetail(reference);
      setDetail(data);
      onTodayLoaded(data.today);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load order.');
    } finally {
      setLoading(false);
    }
  }, [reference, onTodayLoaded]);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (action: 'advance' | 'hold' | 'unhold') => {
    if (!detail) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      let updated: OrderDetailResponse;
      if (action === 'advance') {
        updated = await advanceOrder(
          detail.order.reference,
          actorName,
          detail.order.version,
        );
        setNotice(`Advanced to ${updated.order.stage}.`);
      } else if (action === 'hold') {
        updated = await holdOrder(
          detail.order.reference,
          actorName,
          detail.order.version,
          holdReason,
        );
        setHoldReason('');
        setNotice('Order placed on hold.');
      } else {
        updated = await unholdOrder(
          detail.order.reference,
          actorName,
          detail.order.version,
        );
        setNotice(`Order returned to ${updated.order.stage}.`);
      }
      setDetail(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <section className="card">
        <button className="btn btn-secondary" onClick={onBack}>
          Back to list
        </button>
        <p className="muted">Loading {reference}...</p>
      </section>
    );
  }

  if (!detail) {
    return (
      <section className="card">
        <button className="btn btn-secondary" onClick={onBack}>
          Back to list
        </button>
        {error && <div className="alert alert-error">{error}</div>}
      </section>
    );
  }

  const { order, history } = detail;
  const isHold = order.stage === 'ON_HOLD';
  const isDelivered = order.stage === 'DELIVERED';

  return (
    <section className="card">
      <div className="detail-header">
        <button className="btn btn-secondary" onClick={onBack}>
          Back to list
        </button>
        <h2>{order.reference}</h2>
        <span className={`badge badge-${order.urgency.toLowerCase()}`}>
          {order.urgency.replace('_', ' ')}
        </span>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button className="btn-link" onClick={() => void load()}>
            Reload order
          </button>
        </div>
      )}
      {notice && <div className="alert alert-ok">{notice}</div>}

      <dl className="detail-grid">
        <div>
          <dt>Customer</dt>
          <dd>{order.customerName}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{order.email}</dd>
        </div>
        <div>
          <dt>Service</dt>
          <dd>{order.service}</dd>
        </div>
        <div>
          <dt>Stage</dt>
          <dd>
            {order.stage}
            {isHold && order.heldFrom ? ` (from ${order.heldFrom})` : ''}
          </dd>
        </div>
        <div>
          <dt>Stage since</dt>
          <dd>{order.stageSince}</dd>
        </div>
        <div>
          <dt>Received on</dt>
          <dd>{order.receivedOn}</dd>
        </div>
        <div>
          <dt>Due date</dt>
          <dd>{order.dueDate}</dd>
        </div>
        <div>
          <dt>Needed by</dt>
          <dd>{order.neededBy ?? '—'}</dd>
        </div>
        <div>
          <dt>Hold reason</dt>
          <dd>
            {isHold
              ? order.holdReason ?? 'reason missing'
              : '—'}
          </dd>
        </div>
        <div>
          <dt>Version</dt>
          <dd>{order.version}</dd>
        </div>
        <div>
          <dt>Flags</dt>
          <dd>
            {order.flags.length === 0 ? (
              '—'
            ) : (
              <div className="flags">
                {order.flags.map((f) => (
                  <span key={f} className="badge badge-flag">
                    {f}
                  </span>
                ))}
              </div>
            )}
          </dd>
        </div>
      </dl>

      <div className="detail-actions">
        <div className="field">
          <label htmlFor="detail-actor">Your name</label>
          <input
            id="detail-actor"
            type="text"
            placeholder="e.g. Alex"
            value={actorName}
            onChange={(e) => onActorNameChange(e.target.value)}
          />
        </div>

        {!isHold && !isDelivered && (
          <>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void runAction('advance')}
            >
              Advance to {order.nextStage}
            </button>
            <div className="field">
              <label htmlFor="detail-hold-reason">Hold reason</label>
              <input
                id="detail-hold-reason"
                type="text"
                placeholder="Required to hold"
                value={holdReason}
                onChange={(e) => setHoldReason(e.target.value)}
              />
            </div>
            <button
              className="btn btn-warn"
              disabled={busy}
              onClick={() => void runAction('hold')}
            >
              Put on hold
            </button>
          </>
        )}

        {isHold && (
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={() => void runAction('unhold')}
          >
            Unhold (return to {order.heldFrom})
          </button>
        )}
      </div>

      <h3>History</h3>
      <p className="subtext">History covers only changes made in this app.</p>
      {history.length === 0 ? (
        <p className="muted">No changes recorded in the app yet.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp (real clock)</th>
                <th>Actor</th>
                <th>Action</th>
                <th>From</th>
                <th>To</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {history.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.timestamp).toLocaleString()}</td>
                  <td>{entry.actorName}</td>
                  <td>{entry.action}</td>
                  <td>{entry.fromStage}</td>
                  <td>{entry.toStage}</td>
                  <td>{entry.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
