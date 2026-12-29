import { useCallback, useEffect, useState } from 'react';
import { advanceOrder, fetchOrders, holdOrder, unholdOrder } from '../api';
import type { EnrichedOrder } from '../types';

interface OperationsListProps {
  actorName: string;
  onActorNameChange: (name: string) => void;
  onSelectOrder: (reference: string) => void;
  onTodayLoaded: (today: string) => void;
}

export function OperationsList({
  actorName,
  onActorNameChange,
  onSelectOrder,
  onTodayLoaded,
}: OperationsListProps) {
  const [stageFilter, setStageFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [orders, setOrders] = useState<EnrichedOrder[]>([]);
  const [holdReasons, setHoldReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busyRef, setBusyRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchOrders({
        stage: stageFilter || undefined,
        urgency: urgencyFilter || undefined,
      });
      setOrders(data.orders);
      onTodayLoaded(data.today);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, [stageFilter, urgencyFilter, onTodayLoaded]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (
    order: EnrichedOrder,
    action: 'advance' | 'hold' | 'unhold',
  ) => {
    setError(null);
    setNotice(null);
    setBusyRef(order.reference);

    try {
      if (action === 'advance') {
        await advanceOrder(order.reference, actorName, order.version);
        setNotice(`${order.reference} moved to the next stage.`);
      } else if (action === 'hold') {
        const reason = holdReasons[order.reference] ?? '';
        await holdOrder(order.reference, actorName, order.version, reason);
        setHoldReasons((prev) => ({ ...prev, [order.reference]: '' }));
        setNotice(`${order.reference} placed on hold.`);
      } else {
        await unholdOrder(order.reference, actorName, order.version);
        setNotice(`${order.reference} returned to ${order.heldFrom}.`);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyRef(null);
    }
  };

  return (
    <section className="card">
      <div className="toolbar">
        <div className="field">
          <label htmlFor="ops-actor">Your name (required for changes)</label>
          <input
            id="ops-actor"
            type="text"
            placeholder="e.g. Alex"
            value={actorName}
            onChange={(e) => onActorNameChange(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-stage">Stage</label>
          <select
            id="filter-stage"
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value)}
          >
            <option value="">All stages</option>
            <option value="RECEIVED">RECEIVED</option>
            <option value="DOCS_CHECKED">DOCS_CHECKED</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="ISSUED">ISSUED</option>
            <option value="DELIVERED">DELIVERED</option>
            <option value="ON_HOLD">ON_HOLD</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-urgency">Status</label>
          <select
            id="filter-urgency"
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            <option value="LATE">Late</option>
            <option value="AT_RISK">At risk</option>
            <option value="ON_TRACK">On track</option>
            <option value="DELIVERED">Delivered</option>
          </select>
        </div>

        <button className="btn btn-secondary" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button className="btn-link" onClick={() => void load()}>
            Reload list
          </button>
        </div>
      )}
      {notice && <div className="alert alert-ok">{notice}</div>}

      {loading ? (
        <p className="muted">Loading orders...</p>
      ) : orders.length === 0 ? (
        <p className="muted">No orders match the current filters.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Ref</th>
                <th>Customer</th>
                <th>Service</th>
                <th>Stage</th>
                <th>Due date</th>
                <th>Needed by</th>
                <th>Status</th>
                <th>Flags</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const isBusy = busyRef === order.reference;
                const isHold = order.stage === 'ON_HOLD';
                const isDelivered = order.stage === 'DELIVERED';
                return (
                  <tr key={order.reference}>
                    <td>
                      <button
                        className="btn-link"
                        onClick={() => onSelectOrder(order.reference)}
                      >
                        {order.reference}
                      </button>
                    </td>
                    <td>{order.customerName}</td>
                    <td>{order.service}</td>
                    <td>
                      <span className={isHold ? 'badge badge-hold' : 'badge badge-stage'}>
                        {order.stage}
                      </span>
                      {isHold && order.heldFrom && (
                        <div className="subtext">from {order.heldFrom}</div>
                      )}
                      {isHold && order.holdReason && (
                        <div className="subtext">{order.holdReason}</div>
                      )}
                    </td>
                    <td>{order.dueDate}</td>
                    <td>{order.neededBy ?? '—'}</td>
                    <td>
                      <span className={`badge badge-${order.urgency.toLowerCase()}`}>
                        {order.urgency.replace('_', ' ')}
                      </span>
                    </td>
                    <td>
                      {order.flags.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        <div className="flags">
                          {order.flags.map((flag) => (
                            <span key={flag} className="badge badge-flag">
                              {flag}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="actions-cell">
                      <div className="action-row">
                        {!isHold && !isDelivered && (
                          <>
                            <button
                              className="btn btn-primary"
                              disabled={isBusy}
                              onClick={() => void handleAction(order, 'advance')}
                            >
                              Advance
                            </button>
                            <input
                              className="reason-input"
                              type="text"
                              placeholder="Hold reason"
                              aria-label={`Hold reason for ${order.reference}`}
                              value={holdReasons[order.reference] ?? ''}
                              onChange={(e) =>
                                setHoldReasons((prev) => ({
                                  ...prev,
                                  [order.reference]: e.target.value,
                                }))
                              }
                            />
                            <button
                              className="btn btn-warn"
                              disabled={isBusy}
                              onClick={() => void handleAction(order, 'hold')}
                            >
                              Hold
                            </button>
                          </>
                        )}
                        {isHold && (
                          <button
                            className="btn btn-primary"
                            disabled={isBusy}
                            onClick={() => void handleAction(order, 'unhold')}
                          >
                            Unhold
                          </button>
                        )}
                        {isDelivered && <span className="muted">Complete</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
