import { COMPONENT_REGISTRY } from './componentRegistry';

const bit = (val) => (val === 1 || val === true || val === '1' ? 1 : 0);

function evalCombinational(type, inp) {
  switch (type) {
    case 'CONST_0':
      return { q: 0 };
    case 'CONST_1':
      return { q: 1 };
    case 'AND':
      return { y: inp.a & inp.b };
    case 'OR':
      return { y: inp.a | inp.b };
    case 'NOT':
      return { y: 1 - inp.a };
    case 'NAND':
      return { y: 1 - (inp.a & inp.b) };
    case 'NOR':
      return { y: 1 - (inp.a | inp.b) };
    case 'XOR':
      return { y: inp.a ^ inp.b };
    case 'XNOR':
      return { y: 1 - (inp.a ^ inp.b) };
    case 'HALF_ADDER':
      return { sum: inp.a ^ inp.b, cout: inp.a & inp.b };
    case 'FULL_ADDER':
      return {
        sum: inp.a ^ inp.b ^ inp.cin,
        cout: (inp.a & inp.b) | (inp.a & inp.cin) | (inp.b & inp.cin),
      };
    case 'HALF_SUBTRACTOR':
      return { diff: inp.a ^ inp.b, bout: (1 - inp.a) & inp.b };
    case 'FULL_SUBTRACTOR':
      return {
        diff: inp.a ^ inp.b ^ inp.bin,
        bout: ((1 - inp.a) & inp.b) | ((1 - inp.a) & inp.bin) | (inp.b & inp.bin),
      };
    case 'MUX_2TO1':
      return { y: inp.sel ? inp.d1 : inp.d0 };
    case 'MUX_4TO1': {
      const sel = (inp.s1 << 1) | inp.s0;
      return { y: inp[`d${sel}`] };
    }
    case 'DEMUX_1TO2':
      return { y0: inp.sel === 0 ? inp.d : 0, y1: inp.sel === 1 ? inp.d : 0 };
    case 'DECODER_2TO4': {
      const idx = (inp.a1 << 1) | inp.a0;
      return { y0: idx === 0 ? 1 : 0, y1: idx === 1 ? 1 : 0, y2: idx === 2 ? 1 : 0, y3: idx === 3 ? 1 : 0 };
    }
    case 'ENCODER_4TO2':
      if (inp.d3) return { y1: 1, y0: 1, valid: 1 };
      if (inp.d2) return { y1: 1, y0: 0, valid: 1 };
      if (inp.d1) return { y1: 0, y0: 1, valid: 1 };
      if (inp.d0) return { y1: 0, y0: 0, valid: 1 };
      return { y1: 0, y0: 0, valid: 0 };
    case 'COMPARATOR_1BIT':
      return { lt: inp.a < inp.b ? 1 : 0, eq: inp.a === inp.b ? 1 : 0, gt: inp.a > inp.b ? 1 : 0 };
    default:
      return {};
  }
}

function getCurrentSeqOutputs(type, state = {}, config = {}) {
  if (['SR_LATCH', 'SR_FF', 'D_FF', 'JK_FF', 'T_FF'].includes(type)) {
    const q = bit(state.q ?? 0);
    return { q, qbar: 1 - q };
  }
  if (['REGISTER_PIPO', 'SHIFT_SIPO', 'RING_COUNTER', 'JOHNSON_COUNTER'].includes(type)) {
    const def = type === 'RING_COUNTER' ? [1, 0, 0, 0] : [0, 0, 0, 0];
    const bits = Array.isArray(state.bits) ? state.bits : def;
    return { q0: bits[0] ?? 0, q1: bits[1] ?? 0, q2: bits[2] ?? 0, q3: bits[3] ?? 0 };
  }
  if (type === 'SHIFT_SISO' || type === 'SHIFT_PISO') {
    const bits = Array.isArray(state.bits) ? state.bits : [0, 0, 0, 0];
    return { sout: bits[3] ?? 0 };
  }
  if (type === 'COUNTER_MOD_N') {
    const mod = Math.max(2, Math.min(16, Number(config.mod ?? 10) || 10));
    const count = (Number(state.count ?? 0) || 0) % mod;
    return {
      q0: count & 1,
      q1: (count >> 1) & 1,
      q2: (count >> 2) & 1,
      q3: (count >> 3) & 1,
      tc: count === mod - 1 ? 1 : 0,
    };
  }
  return {};
}

function evalSequential(id, type, inp, prevState = {}, config = {}, warnings = []) {
  const state = { ...prevState };
  const clk = inp.clk ?? 0;
  const prevClk = bit(state.prev_clk ?? 0);
  const rising = prevClk === 0 && clk === 1;
  const preset = inp.preset ?? 0;
  const reset = inp.reset ?? 0;

  if (type === 'SR_LATCH') {
    let q = bit(state.q ?? 0);
    if (inp.s === 1 && inp.r === 1) {
      warnings.push(`SR_LATCH '${id}': invalid state S=1, R=1.`);
      return { outputs: { q: 0, qbar: 0 }, state: { ...state, q: 0, invalid: true } };
    }
    if (inp.s === 1) q = 1;
    else if (inp.r === 1) q = 0;
    return { outputs: { q, qbar: 1 - q }, state: { ...state, q, invalid: false } };
  }

  if (['SR_FF', 'D_FF', 'JK_FF', 'T_FF'].includes(type)) {
    let q = bit(state.q ?? 0);
    let invalid = false;
    if (preset === 1 && reset === 1) {
      warnings.push(`${type} '${id}': simultaneous preset=1 and reset=1.`);
      invalid = true;
    } else if (preset === 1) {
      q = 1;
    } else if (reset === 1) {
      q = 0;
    } else if (rising) {
      if (type === 'D_FF') q = inp.d;
      else if (type === 'T_FF') { if (inp.t) q = 1 - q; }
      else if (type === 'JK_FF') {
        if (inp.j === 1 && inp.k === 1) q = 1 - q;
        else if (inp.j === 1) q = 1;
        else if (inp.k === 1) q = 0;
      } else if (type === 'SR_FF') {
        if (inp.s === 1 && inp.r === 1) {
          warnings.push(`SR_FF '${id}': invalid clocked input S=1, R=1.`);
          invalid = true;
        } else if (inp.s === 1) q = 1;
        else if (inp.r === 1) q = 0;
      }
    }
    return { outputs: { q, qbar: 1 - q }, state: { ...state, q, prev_clk: clk, invalid } };
  }

  if (type === 'REGISTER_PIPO') {
    let bits = Array.isArray(state.bits) ? [...state.bits] : [0, 0, 0, 0];
    if (reset === 1) bits = [0, 0, 0, 0];
    else if (rising) bits = [inp.d0, inp.d1, inp.d2, inp.d3];
    return { outputs: { q0: bits[0], q1: bits[1], q2: bits[2], q3: bits[3] }, state: { ...state, bits, prev_clk: clk } };
  }

  if (type === 'SHIFT_SISO' || type === 'SHIFT_SIPO') {
    let bits = Array.isArray(state.bits) ? [...state.bits] : [0, 0, 0, 0];
    if (reset === 1) bits = [0, 0, 0, 0];
    else if (rising) bits = [inp.sin, bits[0], bits[1], bits[2]];
    const outputs = type === 'SHIFT_SISO' ? { sout: bits[3] } : { q0: bits[0], q1: bits[1], q2: bits[2], q3: bits[3] };
    return { outputs, state: { ...state, bits, prev_clk: clk } };
  }

  if (type === 'SHIFT_PISO') {
    let bits = Array.isArray(state.bits) ? [...state.bits] : [0, 0, 0, 0];
    if (reset === 1) bits = [0, 0, 0, 0];
    else if (rising) bits = inp.load === 1 ? [inp.d0, inp.d1, inp.d2, inp.d3] : [0, bits[0], bits[1], bits[2]];
    return { outputs: { sout: bits[3] }, state: { ...state, bits, prev_clk: clk } };
  }

  if (type === 'RING_COUNTER') {
    let bits = Array.isArray(state.bits) ? [...state.bits] : [1, 0, 0, 0];
    if (reset === 1) bits = [1, 0, 0, 0];
    else if (rising) bits = [bits[3], bits[0], bits[1], bits[2]];
    return { outputs: { q0: bits[0], q1: bits[1], q2: bits[2], q3: bits[3] }, state: { ...state, bits, prev_clk: clk } };
  }

  if (type === 'JOHNSON_COUNTER') {
    let bits = Array.isArray(state.bits) ? [...state.bits] : [0, 0, 0, 0];
    if (reset === 1) bits = [0, 0, 0, 0];
    else if (rising) bits = [1 - bits[3], bits[0], bits[1], bits[2]];
    return { outputs: { q0: bits[0], q1: bits[1], q2: bits[2], q3: bits[3] }, state: { ...state, bits, prev_clk: clk } };
  }

  if (type === 'COUNTER_MOD_N') {
    const mod = Math.max(2, Math.min(16, Number(config.mod ?? 10) || 10));
    let count = (Number(state.count ?? 0) || 0) % mod;
    if (reset === 1) count = 0;
    else if (rising) count = (count + 1) % mod;
    return {
      outputs: { q0: count & 1, q1: (count >> 1) & 1, q2: (count >> 2) & 1, q3: (count >> 3) & 1, tc: count === mod - 1 ? 1 : 0 },
      state: { ...state, count, prev_clk: clk },
    };
  }

  return { outputs: {}, state };
}

export function simulateCircuitGraph(nodes = [], wires = [], sequentialState = {}, resetSequential = false) {
  const errors = [];
  const warnings = [];
  const seqIn = resetSequential ? {} : { ...sequentialState };
  const nodeById = new Map();

  for (const node of nodes) {
    const id = String(node?.id || '').trim();
    const type = String(node?.type || '').trim();
    if (!id || !COMPONENT_REGISTRY[type]) {
      errors.push(`Unsupported or invalid node '${id}' (${type}).`);
      continue;
    }
    nodeById.set(id, node);
  }

  const validWires = [];
  const driverForInput = new Map();
  for (const wire of wires) {
    const wid = String(wire?.id || '');
    const fromNode = String(wire?.fromNode || '');
    const fromPin = String(wire?.fromPin || '');
    const toNode = String(wire?.toNode || '');
    const toPin = String(wire?.toPin || '');
    const src = nodeById.get(fromNode);
    const dst = nodeById.get(toNode);
    if (!src || !dst) {
      errors.push(`Wire '${wid}' references missing node.`);
      continue;
    }
    const srcSpec = COMPONENT_REGISTRY[src.type];
    const dstSpec = COMPONENT_REGISTRY[dst.type];
    if (!srcSpec.outputs.includes(fromPin) || !dstSpec.inputs.includes(toPin)) {
      errors.push(`Wire '${wid}' has invalid terminal direction (${fromNode}.${fromPin} -> ${toNode}.${toPin}).`);
      continue;
    }
    const key = `${toNode}::${toPin}`;
    if (driverForInput.has(key)) {
      errors.push(`Multiple drivers connected to input ${toNode}.${toPin}.`);
      continue;
    }
    driverForInput.set(key, { wid, fromNode, fromPin });
    validWires.push(wire);
  }

  for (const [id, node] of nodeById.entries()) {
    for (const pin of COMPONENT_REGISTRY[node.type].inputs) {
      if (!driverForInput.has(`${id}::${pin}`)) {
        warnings.push(`Unconnected input ${id}.${pin} defaults to 0.`);
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, nodeOutputs: {}, wireStates: {}, probeOutputs: {}, sequentialState: seqIn, operationTrace: [], diagnostics: { errors, warnings } };
  }

  const combIds = [...nodeById.entries()].filter(([, n]) => !COMPONENT_REGISTRY[n.type].sequential).map(([id]) => id);
  const inDegree = new Map(combIds.map((id) => [id, 0]));
  const adj = new Map(combIds.map((id) => [id, []]));

  for (const [key, drv] of driverForInput.entries()) {
    const [toNode] = key.split('::');
    if (inDegree.has(toNode) && inDegree.has(drv.fromNode)) {
      adj.get(drv.fromNode).push(toNode);
      inDegree.set(toNode, inDegree.get(toNode) + 1);
    }
  }

  const queue = combIds.filter((id) => inDegree.get(id) === 0);
  const topoOrder = [];
  while (queue.length > 0) {
    const curr = queue.shift();
    topoOrder.push(curr);
    for (const nxt of adj.get(curr)) {
      inDegree.set(nxt, inDegree.get(nxt) - 1);
      if (inDegree.get(nxt) === 0) queue.push(nxt);
    }
  }

  if (topoOrder.length !== combIds.length) {
    errors.push('Combinational cycle detected. Break feedback loops with a clocked sequential element.');
    return { valid: false, nodeOutputs: {}, wireStates: {}, probeOutputs: {}, sequentialState: seqIn, operationTrace: [], diagnostics: { errors, warnings } };
  }

  const nodeOutputs = {};
  const newSeqState = {};
  const operationTrace = [];

  for (const [id, node] of nodeById.entries()) {
    if (COMPONENT_REGISTRY[node.type].sequential) {
      nodeOutputs[id] = getCurrentSeqOutputs(node.type, seqIn[id], node.config);
    }
  }

  for (const id of topoOrder) {
    const node = nodeById.get(id);
    const cfg = node.config || {};
    let inp = {};
    let out = {};
    if (node.type === 'SWITCH') {
      out = { q: bit(cfg.value ?? 0) };
    } else if (node.type === 'CLOCK') {
      out = { clk: bit(cfg.value ?? 0) };
    } else if (node.type === 'PROBE') {
      const drv = driverForInput.get(`${id}::d`);
      inp = { d: drv ? (nodeOutputs[drv.fromNode]?.[drv.fromPin] ?? 0) : 0 };
      out = { value: inp.d };
    } else {
      for (const pin of COMPONENT_REGISTRY[node.type].inputs) {
        const drv = driverForInput.get(`${id}::${pin}`);
        inp[pin] = drv ? (nodeOutputs[drv.fromNode]?.[drv.fromPin] ?? 0) : 0;
      }
      out = evalCombinational(node.type, inp);
    }
    nodeOutputs[id] = out;
    operationTrace.push({ nodeId: id, type: node.type, inputs: inp, outputs: out });
  }

  for (const [id, node] of nodeById.entries()) {
    if (!COMPONENT_REGISTRY[node.type].sequential) continue;
    const inp = {};
    for (const pin of COMPONENT_REGISTRY[node.type].inputs) {
      const drv = driverForInput.get(`${id}::${pin}`);
      inp[pin] = drv ? (nodeOutputs[drv.fromNode]?.[drv.fromPin] ?? 0) : 0;
    }
    const { outputs, state } = evalSequential(id, node.type, inp, seqIn[id], node.config, warnings);
    nodeOutputs[id] = outputs;
    newSeqState[id] = state;
    operationTrace.push({ nodeId: id, type: node.type, inputs: inp, outputs, sequential: true });
  }

  for (const id of topoOrder) {
    const node = nodeById.get(id);
    if (['SWITCH', 'CLOCK', 'CONST_0', 'CONST_1'].includes(node.type)) continue;
    if (node.type === 'PROBE') {
      const drv = driverForInput.get(`${id}::d`);
      nodeOutputs[id] = { value: drv ? (nodeOutputs[drv.fromNode]?.[drv.fromPin] ?? 0) : 0 };
    } else {
      const inp = {};
      for (const pin of COMPONENT_REGISTRY[node.type].inputs) {
        const drv = driverForInput.get(`${id}::${pin}`);
        inp[pin] = drv ? (nodeOutputs[drv.fromNode]?.[drv.fromPin] ?? 0) : 0;
      }
      nodeOutputs[id] = evalCombinational(node.type, inp);
    }
  }

  const wireStates = {};
  for (const w of validWires) {
    wireStates[String(w.id)] = nodeOutputs[String(w.fromNode)]?.[String(w.fromPin)] ?? 0;
  }
  const probeOutputs = {};
  for (const [id, node] of nodeById.entries()) {
    if (node.type === 'PROBE') {
      probeOutputs[id] = { label: node.label || id, value: nodeOutputs[id]?.value ?? 0 };
    }
  }

  return {
    valid: true,
    nodeOutputs,
    wireStates,
    probeOutputs,
    sequentialState: newSeqState,
    operationTrace,
    diagnostics: { errors, warnings },
  };
}
