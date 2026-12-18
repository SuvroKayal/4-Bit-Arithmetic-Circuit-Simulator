import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { defaultInputs, engineMap } from '../circuitEngine';
import {
  isFallbackEligibleError,
  simulateCircuitApi,
  validateCircuitInputs,
} from '../services/api';
import { buildCircuitSearchParams, parseCircuitSearchParams } from '../utils/circuitUrlParams';
import { markCircuitVisited } from '../utils/progressStore';

const OPS = ['add', 'sub', 'inc', 'dec'];

export function useCircuitSimulation(circuit, circuitId) {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialParsed = circuit
    ? parseCircuitSearchParams(circuit.id, searchParams)
    : { inputs: null, error: null };

  const [inputs, setInputs] = useState(
    () => initialParsed.inputs || { ...(defaultInputs[circuitId] || defaultInputs['mux-4to1']) }
  );
  const [urlError, setUrlError] = useState(() => initialParsed.error);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => initialParsed.error);

  useEffect(() => {
    if (!circuit) return;
    markCircuitVisited(circuit.id);
    setResult(null);
  }, [circuit?.id]);

  const searchKey = searchParams.toString();
  useEffect(() => {
    if (!circuit) return;
    const parsed = parseCircuitSearchParams(circuit.id, searchParams);
    if (parsed.error) {
      setUrlError(parsed.error);
      setError(parsed.error);
      setResult(null);
      return;
    }
    setUrlError(null);
    setInputs((prev) => {
      const same = Object.keys(parsed.inputs).every((k) => prev[k] === parsed.inputs[k]);
      return same ? prev : parsed.inputs;
    });
  }, [circuit?.id, searchKey]);

  const applyInputs = useCallback(
    (updater) => {
      if (!circuit) return;
      const next = typeof updater === 'function' ? updater(inputs) : updater;
      setInputs(next);
      setUrlError(null);
      const nextParams = buildCircuitSearchParams(circuit.id, next);
      if (nextParams.toString() !== searchParams.toString()) {
        setSearchParams(nextParams);
      }
    },
    [circuit?.id, inputs, searchParams, setSearchParams]
  );

  const executeSimulation = useCallback(
    async (targetInputs, signal) => {
      if (!circuit) return null;
      const validationError = validateCircuitInputs(circuit.id, targetInputs);
      if (validationError) {
        setError(validationError);
        setResult(null);
        return null;
      }

      setLoading(true);
      setError(null);
      try {
        const data = await simulateCircuitApi(circuit.id, targetInputs, signal);
        if (!signal?.aborted) {
          setResult(data);
          setLoading(false);
        }
        return data;
      } catch (err) {
        if (signal?.aborted || err.name === 'AbortError') return null;
        setLoading(false);
        if (!isFallbackEligibleError(err)) {
          setError(err.message);
          setResult(null);
          return null;
        }
        setError('Backend simulation service is unavailable. Showing local offline fallback.');
        const fallback = engineMap[circuit.id](targetInputs);
        setResult(fallback);
        return fallback;
      }
    },
    [circuit]
  );

  const toggleBit = useCallback(
    (key) => {
      applyInputs((current) => ({ ...current, [key]: current[key] ? 0 : 1 }));
    },
    [applyInputs]
  );

  const toggleNibbleBit = useCallback(
    (key, bitPos) => {
      applyInputs((current) => ({ ...current, [key]: (current[key] ?? 0) ^ (1 << bitPos) }));
    },
    [applyInputs]
  );

  const cycleOperation = useCallback(() => {
    applyInputs((current) => {
      const nextIdx = (OPS.indexOf(current.operation || 'add') + 1) % OPS.length;
      return { ...current, operation: OPS[nextIdx] };
    });
  }, [applyInputs]);

  return {
    inputs,
    urlError,
    result,
    loading,
    error,
    applyInputs,
    executeSimulation,
    toggleBit,
    toggleNibbleBit,
    cycleOperation,
  };
}
