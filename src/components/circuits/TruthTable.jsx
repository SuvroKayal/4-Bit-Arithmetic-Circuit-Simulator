import { useEffect, useMemo, useState } from 'react';
import { truthTableFor } from '../../circuitEngine';
import { fetchTruthTableApi, isFallbackEligibleError } from '../../services/api';

export default function TruthTable({ circuit, currentInputs, onSelectRow }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [source, setSource] = useState(null);
  const [filters, setFilters] = useState({ a: '', b: '', cin: '', operation: '' });

  useEffect(() => {
    setFilters({ a: '', b: '', cin: '', operation: '' });
    setRows([]);
    setLoading(true);
    setError(null);
    setSource(null);

    const controller = new AbortController();

    fetchTruthTableApi(circuit.id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setRows(Array.isArray(data?.rows) ? data.rows : []);
          setSource('backend');
          setLoading(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || err.name === 'AbortError') return;
        setLoading(false);
        if (!isFallbackEligibleError(err)) {
          setError(err.message);
          setRows([]);
          setSource(null);
        } else {
          setError('Backend unavailable — showing local offline truth table.');
          setRows(truthTableFor(circuit.id));
          setSource('offline-fallback');
        }
      });

    return () => controller.abort();
  }, [circuit.id]);

  const largeTable = ['adder-4bit', 'subtractor-4bit', 'arithmetic-unit'].includes(circuit.id);
  const filteredRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          !largeTable ||
          ((filters.a === '' || row.input.a === Number(filters.a)) &&
            (filters.b === '' || row.input.b === Number(filters.b)) &&
            (filters.cin === '' || row.input.cin === Number(filters.cin)) &&
            (filters.operation === '' || row.input.operation === filters.operation))
      ),
    [rows, filters, largeTable]
  );

  const headers = circuit.inputs.concat(circuit.outputLabels.map((label) => label.toLowerCase()));

  const updateNumericFilter = (key, raw) => {
    if (raw === '') {
      setFilters((f) => ({ ...f, [key]: '' }));
      return;
    }
    const parsed = Number(raw);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(0, Math.min(15, Math.trunc(parsed)));
      setFilters((f) => ({ ...f, [key]: String(clamped) }));
    }
  };

  return (
    <>
      <div className="table-source-meta">
        <span className="mono tiny">
          {loading
            ? 'LOADING FROM BACKEND...'
            : source === 'backend'
              ? 'SOURCE: FASTAPI BACKEND'
              : source === 'offline-fallback'
                ? 'SOURCE: LOCAL OFFLINE FALLBACK'
                : 'SOURCE: UNAVAILABLE'}
        </span>
      </div>
      {error && (
        <p className="table-error-note" role="status">
          {error}
        </p>
      )}
      {largeTable && (
        <div className="truth-filters">
          <label>
            A
            <input
              type="number"
              min="0"
              max="15"
              value={filters.a}
              onChange={(event) => updateNumericFilter('a', event.target.value)}
              placeholder="any"
            />
          </label>
          <label>
            B
            <input
              type="number"
              min="0"
              max="15"
              value={filters.b}
              onChange={(event) => updateNumericFilter('b', event.target.value)}
              placeholder="any"
            />
          </label>
          {circuit.id === 'adder-4bit' && (
            <label>
              Cin
              <select
                value={filters.cin}
                onChange={(event) => setFilters({ ...filters, cin: event.target.value })}
              >
                <option value="">all</option>
                <option value="0">0</option>
                <option value="1">1</option>
              </select>
            </label>
          )}
          {circuit.id === 'arithmetic-unit' && (
            <label>
              Mode
              <select
                value={filters.operation}
                onChange={(event) => setFilters({ ...filters, operation: event.target.value })}
              >
                <option value="">all</option>
                <option value="add">add</option>
                <option value="sub">sub</option>
                <option value="inc">inc</option>
                <option value="dec">dec</option>
              </select>
            </label>
          )}
          <span>
            {filteredRows.length} / {rows.length} rows
          </span>
        </div>
      )}
      <div className="truth-wrap">
        {loading ? (
          <div className="truth-loading">Loading truth table from backend...</div>
        ) : (
          <table className="truth-table">
            <thead>
              <tr>
                {headers.map((header) => (
                  <th key={header}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, index) => {
                const isCurrent =
                  currentInputs &&
                  circuit.inputs.every((key) =>
                    circuit.id === 'arithmetic-unit' && key === 'b'
                      ? true
                      : row.input[key] === currentInputs[key]
                  );
                return (
                  <tr
                    key={index}
                    className={[isCurrent && 'is-current-row', onSelectRow && 'is-clickable']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={onSelectRow ? () => onSelectRow(row.input) : undefined}
                    onKeyDown={
                      onSelectRow
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectRow(row.input);
                            }
                          }
                        : undefined
                    }
                    tabIndex={onSelectRow ? 0 : undefined}
                    role={onSelectRow ? 'button' : undefined}
                    aria-pressed={onSelectRow ? isCurrent : undefined}
                    title={onSelectRow ? 'Click to load this input combination' : undefined}
                  >
                    {circuit.inputs.map((key) => (
                      <td key={key}>{row.input[key]}</td>
                    ))}
                    {circuit.outputLabels.map((label, i) => {
                      const key =
                        circuit.id === 'mux-4to1'
                          ? 'y'
                          : circuit.id === 'full-adder'
                            ? ['sum', 'cout'][i]
                            : circuit.id === 'full-subtractor'
                              ? ['difference', 'bout'][i]
                              : circuit.id === 'adder-4bit'
                                ? ['sum', 'cout'][i]
                                : circuit.id === 'subtractor-4bit'
                                  ? ['difference', 'borrow'][i]
                                  : ['result', 'flag'][i];
                      return (
                        <td key={label}>
                          <b>
                            {typeof row.output[key] === 'number' &&
                            ['sum', 'difference', 'result'].includes(key) &&
                            !['full-adder', 'full-subtractor'].includes(circuit.id)
                              ? row.output[key].toString(2).padStart(4, '0')
                              : row.output[key]}
                          </b>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
