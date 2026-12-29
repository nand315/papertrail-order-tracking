import { type FormEvent, useState } from 'react';
import { lookupCustomerStatus } from '../api';
import type { CustomerStatusResponse } from '../types';

export function CustomerStatus() {
  const [reference, setReference] = useState('');
  const [email, setEmail] = useState('');
  const [result, setResult] = useState<CustomerStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const data = await lookupCustomerStatus(reference, email);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card narrow">
      <h2>Check your order status</h2>
      <p className="muted">
        Enter your order reference and the email address used when you placed your order.
      </p>

      <form className="stack" onSubmit={(e) => void handleSubmit(e)}>
        <div className="field">
          <label htmlFor="cust-ref">Order reference</label>
          <input
            id="cust-ref"
            type="text"
            placeholder="e.g. PT-1003"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label htmlFor="cust-email">Email address</label>
          <input
            id="cust-email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <button className="btn btn-primary" type="submit" disabled={loading}>
          {loading ? 'Checking...' : 'Check status'}
        </button>
      </form>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {result && (
        <div className="status-card">
          <div className="status-header">
            <strong>{result.reference}</strong>
            <span>{result.serviceLabel}</span>
          </div>
          <p className="status-main">{result.statusMessage}</p>
          {result.estimatedDueDate && (
            <p className="subtext">
              Target completion date: <strong>{result.estimatedDueDate}</strong>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
