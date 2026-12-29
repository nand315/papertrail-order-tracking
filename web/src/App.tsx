import { useCallback, useState } from 'react';
import { CustomerStatus } from './components/CustomerStatus';
import { OperationsList } from './components/OperationsList';
import { OrderDetail } from './components/OrderDetail';
import { TodaysTen } from './components/TodaysTen';

type Tab = 'ops' | 'today10' | 'customer';

export default function App() {
  const [tab, setTab] = useState<Tab>('ops');
  const [selectedRef, setSelectedRef] = useState<string | null>(null);
  const [actorName, setActorName] = useState('');
  const [today, setToday] = useState<string | null>(null);

  const handleTodayLoaded = useCallback((value: string) => {
    setToday(value);
  }, []);

  const openOrder = (ref: string) => {
    setSelectedRef(ref);
    setTab('ops');
  };

  return (
    <div className="page">
      <header className="topbar">
        <div>
          <h1>PaperTrail</h1>
          <p className="subtext">
            Order tracking{today ? ` · Reference date: ${today}` : ''}
          </p>
        </div>

        <nav className="tabs" aria-label="Main navigation">
          <button
            className={tab === 'ops' ? 'tab tab-active' : 'tab'}
            onClick={() => {
              setSelectedRef(null);
              setTab('ops');
            }}
          >
            Operations
          </button>
          <button
            className={tab === 'today10' ? 'tab tab-active' : 'tab'}
            onClick={() => {
              setSelectedRef(null);
              setTab('today10');
            }}
          >
            Today&apos;s 10
          </button>
          <button
            className={tab === 'customer' ? 'tab tab-active' : 'tab'}
            onClick={() => {
              setSelectedRef(null);
              setTab('customer');
            }}
          >
            Customer Status
          </button>
        </nav>
      </header>

      {tab === 'ops' && !selectedRef && (
        <OperationsList
          actorName={actorName}
          onActorNameChange={setActorName}
          onSelectOrder={openOrder}
          onTodayLoaded={handleTodayLoaded}
        />
      )}

      {tab === 'ops' && selectedRef && (
        <OrderDetail
          reference={selectedRef}
          actorName={actorName}
          onActorNameChange={setActorName}
          onBack={() => setSelectedRef(null)}
          onTodayLoaded={handleTodayLoaded}
        />
      )}

      {tab === 'today10' && (
        <TodaysTen
          onSelectOrder={openOrder}
          onTodayLoaded={handleTodayLoaded}
        />
      )}

      {tab === 'customer' && <CustomerStatus />}
    </div>
  );
}
