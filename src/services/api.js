const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export function isFallbackEligibleError(err) {
  if (!err || err.name === 'AbortError') return false;
  if (!err.status) return true;
  return err.status >= 500;
}

export function validateCircuitInputs(circuitId, inputs) {
  if (!inputs || typeof inputs !== 'object') {
    return 'Inputs must be provided as an object.';
  }

  const isBit = (v) => v === 0 || v === 1;
  const isNibble = (v) => Number.isInteger(v) && v >= 0 && v <= 15;

  switch (circuitId) {
    case 'mux-4to1':
      for (const k of ['d0', 'd1', 'd2', 'd3', 's0', 's1']) {
        if (!isBit(inputs[k])) return `Input ${k.toUpperCase()} must be 0 or 1.`;
      }
      return null;
    case 'full-adder':
      for (const k of ['a', 'b', 'cin']) {
        if (!isBit(inputs[k])) return `Input ${k} must be 0 or 1.`;
      }
      return null;
    case 'adder-4bit':
      if (!isNibble(inputs.a) || !isNibble(inputs.b)) return 'Inputs A and B must be integers between 0 and 15.';
      if (!isBit(inputs.cin)) return 'Input Cin must be 0 or 1.';
      return null;
    case 'full-subtractor':
      for (const k of ['a', 'b', 'bin']) {
        if (!isBit(inputs[k])) return `Input ${k} must be 0 or 1.`;
      }
      return null;
    case 'subtractor-4bit':
      if (!isNibble(inputs.a) || !isNibble(inputs.b)) return 'Inputs A and B must be integers between 0 and 15.';
      return null;
    case 'arithmetic-unit':
      if (!isNibble(inputs.a) || !isNibble(inputs.b)) return 'Inputs A and B must be integers between 0 and 15.';
      if (!['add', 'sub', 'inc', 'dec'].includes(inputs.operation)) {
        return 'Operation must be one of add, sub, inc, or dec.';
      }
      return null;
    default:
      return `Unknown circuit '${circuitId}'.`;
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detailMessage =
      typeof payload?.detail === 'string'
        ? payload.detail
        : payload?.detail?.message || `Request failed with status ${response.status}.`;
    throw new ApiError(detailMessage, response.status, payload?.detail || null);
  }

  return payload;
}

export async function checkHealth(signal) {
  return request('/health', { method: 'GET', signal });
}

export async function fetchCircuits(signal) {
  return request('/circuits', { method: 'GET', signal });
}

export async function fetchCircuitDetail(circuitId, signal) {
  return request(`/circuits/${encodeURIComponent(circuitId)}`, { method: 'GET', signal });
}

export async function simulateCircuitApi(circuitId, inputs, signal) {
  const validationError = validateCircuitInputs(circuitId, inputs);
  if (validationError) {
    throw new ApiError(validationError, 422);
  }
  return request(`/circuits/${encodeURIComponent(circuitId)}/simulate`, {
    method: 'POST',
    body: JSON.stringify({ inputs }),
    signal,
  });
}

export async function fetchTruthTableApi(circuitId, signal) {
  return request(`/circuits/${encodeURIComponent(circuitId)}/truth-table`, {
    method: 'GET',
    signal,
  });
}

export async function submitFeedbackApi(payload, signal) {
  if (!payload?.subject?.trim() || !payload?.message?.trim()) {
    throw new ApiError('Subject and message are required.', 422);
  }
  return request('/feedback', {
    method: 'POST',
    body: JSON.stringify({
      category: payload.category || 'General Feedback',
      subject: payload.subject.trim(),
      message: payload.message.trim(),
    }),
    signal,
  });
}

export async function explainOperationApi(payload, signal) {
  return request('/instructor/explain', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function askWhyApi(payload, signal) {
  return request('/instructor/ask-why', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function graphExplainApi(payload, signal) {
  return request('/instructor/graph-explain', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function assessAnswerApi(payload, signal) {
  return request('/instructor/assess', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function speakTextApi(payload, signal) {
  const response = await fetch(`${API_BASE}/voice/speak`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: payload?.text || '',
    }),
    signal,
  });

  if (!response.ok) {
    let errPayload = null;
    try {
      errPayload = await response.json();
    } catch {
      errPayload = null;
    }
    const detailMessage =
      typeof errPayload?.detail === 'string'
        ? errPayload.detail
        : `Voice synthesis failed with status ${response.status}.`;
    throw new ApiError(detailMessage, response.status, errPayload?.detail || null);
  }

  const blob = await response.blob();
  return {
    blob,
    contentType: response.headers.get('content-type') || 'audio/wav',
    provider: response.headers.get('x-lumen-tts-provider') || 'external',
  };
}

export async function simulateGraphApi(payload, signal) {
  return request('/circuits/graph/simulate', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function saveCustomCircuitApi(payload, signal) {
  return request('/learning/saved-circuits', {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function listSavedCircuitsApi(signal) {
  return request('/learning/saved-circuits', { method: 'GET', signal });
}

export async function deleteSavedCircuitApi(circuitId, signal) {
  const response = await fetch(`${API_BASE}/learning/saved-circuits/${encodeURIComponent(circuitId)}`, {
    method: 'DELETE',
    credentials: 'include',
    signal,
  });
  if (!response.ok) {
    throw new ApiError(`Delete failed (${response.status}).`, response.status);
  }
}
