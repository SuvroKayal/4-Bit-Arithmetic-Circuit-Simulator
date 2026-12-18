import { defaultInputs } from '../circuitEngine';

const PARAM_KEYS = {
  'mux-4to1': [
    ['d0', 'D0'],
    ['d1', 'D1'],
    ['d2', 'D2'],
    ['d3', 'D3'],
    ['s0', 'S0'],
    ['s1', 'S1'],
  ],
  'full-adder': [
    ['a', 'A'],
    ['b', 'B'],
    ['cin', 'Cin'],
  ],
  'adder-4bit': [
    ['a', 'A'],
    ['b', 'B'],
    ['cin', 'Cin'],
  ],
  'full-subtractor': [
    ['a', 'A'],
    ['b', 'B'],
    ['bin', 'Bin'],
  ],
  'subtractor-4bit': [
    ['a', 'A'],
    ['b', 'B'],
  ],
  'arithmetic-unit': [
    ['a', 'A'],
    ['b', 'B'],
    ['operation', 'op'],
  ],
};

function getParamCaseInsensitive(searchParams, names) {
  for (const [k, v] of searchParams.entries()) {
    if (names.includes(k.toLowerCase())) return v;
  }
  return null;
}

export function parseCircuitSearchParams(circuitId, searchParams) {
  const defaults = defaultInputs[circuitId];
  if (!defaults) return { inputs: null, error: `Unknown circuit '${circuitId}'.` };

  const mapping = PARAM_KEYS[circuitId] || [];
  const next = { ...defaults };
  let hasAnyParam = false;

  for (const [internalKey, urlKey] of mapping) {
    const aliases =
      internalKey === 'operation'
        ? ['op', 'operation']
        : [internalKey.toLowerCase(), urlKey.toLowerCase()];
    const raw = getParamCaseInsensitive(searchParams, aliases);
    if (raw === null) continue;
    hasAnyParam = true;

    if (internalKey === 'operation') {
      const op = raw.trim().toLowerCase();
      if (!['add', 'sub', 'inc', 'dec'].includes(op)) {
        return {
          inputs: null,
          error: `Invalid URL parameter 'op=${raw}'. Expected add, sub, inc, or dec.`,
        };
      }
      next.operation = op;
      continue;
    }

    if (!/^\d+$/.test(raw.trim())) {
      return {
        inputs: null,
        error: `Invalid URL parameter '${urlKey}=${raw}'. Must be a valid integer.`,
      };
    }

    const num = Number(raw.trim());
    const isFourBit =
      ['adder-4bit', 'subtractor-4bit', 'arithmetic-unit'].includes(circuitId) &&
      (internalKey === 'a' || internalKey === 'b');

    if (isFourBit) {
      if (!Number.isInteger(num) || num < 0 || num > 15) {
        return {
          inputs: null,
          error: `Invalid URL parameter '${urlKey}=${raw}'. Must be between 0 and 15.`,
        };
      }
    } else if (num !== 0 && num !== 1) {
      return {
        inputs: null,
        error: `Invalid URL parameter '${urlKey}=${raw}'. Binary input must be 0 or 1.`,
      };
    }

    next[internalKey] = num;
  }

  return { inputs: next, error: null, hasAnyParam };
}

export function buildCircuitSearchParams(circuitId, inputs) {
  const params = new URLSearchParams();
  const mapping = PARAM_KEYS[circuitId] || [];
  for (const [internalKey, urlKey] of mapping) {
    if (inputs[internalKey] !== undefined) {
      params.set(urlKey, String(inputs[internalKey]));
    }
  }
  return params;
}

export function buildCircuitShareUrl(
  circuitId,
  inputs,
  origin = typeof window !== 'undefined' ? window.location.origin : ''
) {
  const params = buildCircuitSearchParams(circuitId, inputs);
  const query = params.toString();
  const base = `${origin}/app/circuit/${encodeURIComponent(circuitId)}`;
  return query ? `${base}?${query}` : base;
}
