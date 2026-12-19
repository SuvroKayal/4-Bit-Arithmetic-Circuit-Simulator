export const COMPONENT_REGISTRY = {
  // Inputs & Outputs
  SWITCH: { type: 'SWITCH', label: 'Input Switch', category: 'io', sequential: false, inputs: [], outputs: ['q'], defaultConfig: { value: 0 } },
  CONST_0: { type: 'CONST_0', label: 'Constant 0', category: 'io', sequential: false, inputs: [], outputs: ['q'], defaultConfig: {} },
  CONST_1: { type: 'CONST_1', label: 'Constant 1', category: 'io', sequential: false, inputs: [], outputs: ['q'], defaultConfig: {} },
  CLOCK: { type: 'CLOCK', label: 'Clock', category: 'io', sequential: false, inputs: [], outputs: ['clk'], defaultConfig: { value: 0 } },
  PROBE: { type: 'PROBE', label: 'Output LED', category: 'io', sequential: false, inputs: ['d'], outputs: [], defaultConfig: {} },

  // Basic Logic Gates
  AND: { type: 'AND', label: 'AND Gate', category: 'gates', sequential: false, inputs: ['a', 'b'], outputs: ['y'], defaultConfig: {} },
  OR: { type: 'OR', label: 'OR Gate', category: 'gates', sequential: false, inputs: ['a', 'b'], outputs: ['y'], defaultConfig: {} },
  NOT: { type: 'NOT', label: 'NOT Gate', category: 'gates', sequential: false, inputs: ['a'], outputs: ['y'], defaultConfig: {} },
  NAND: { type: 'NAND', label: 'NAND Gate', category: 'gates', sequential: false, inputs: ['a', 'b'], outputs: ['y'], defaultConfig: {} },
  NOR: { type: 'NOR', label: 'NOR Gate', category: 'gates', sequential: false, inputs: ['a', 'b'], outputs: ['y'], defaultConfig: {} },
  XOR: { type: 'XOR', label: 'XOR Gate', category: 'gates', sequential: false, inputs: ['a', 'b'], outputs: ['y'], defaultConfig: {} },
  XNOR: { type: 'XNOR', label: 'XNOR Gate', category: 'gates', sequential: false, inputs: ['a', 'b'], outputs: ['y'], defaultConfig: {} },

  // Combinational Blocks
  HALF_ADDER: { type: 'HALF_ADDER', label: 'Half Adder', category: 'combinational', sequential: false, inputs: ['a', 'b'], outputs: ['sum', 'cout'], defaultConfig: {} },
  FULL_ADDER: { type: 'FULL_ADDER', label: 'Full Adder', category: 'combinational', sequential: false, inputs: ['a', 'b', 'cin'], outputs: ['sum', 'cout'], defaultConfig: {} },
  HALF_SUBTRACTOR: { type: 'HALF_SUBTRACTOR', label: 'Half Subtractor', category: 'combinational', sequential: false, inputs: ['a', 'b'], outputs: ['diff', 'bout'], defaultConfig: {} },
  FULL_SUBTRACTOR: { type: 'FULL_SUBTRACTOR', label: 'Full Subtractor', category: 'combinational', sequential: false, inputs: ['a', 'b', 'bin'], outputs: ['diff', 'bout'], defaultConfig: {} },
  MUX_2TO1: { type: 'MUX_2TO1', label: '2:1 MUX', category: 'combinational', sequential: false, inputs: ['d0', 'd1', 'sel'], outputs: ['y'], defaultConfig: {} },
  MUX_4TO1: { type: 'MUX_4TO1', label: '4:1 MUX', category: 'combinational', sequential: false, inputs: ['d0', 'd1', 'd2', 'd3', 's0', 's1'], outputs: ['y'], defaultConfig: {} },
  DEMUX_1TO2: { type: 'DEMUX_1TO2', label: '1:2 DEMUX', category: 'combinational', sequential: false, inputs: ['d', 'sel'], outputs: ['y0', 'y1'], defaultConfig: {} },
  DECODER_2TO4: { type: 'DECODER_2TO4', label: '2:4 Decoder', category: 'combinational', sequential: false, inputs: ['a0', 'a1'], outputs: ['y0', 'y1', 'y2', 'y3'], defaultConfig: {} },
  ENCODER_4TO2: { type: 'ENCODER_4TO2', label: '4:2 Encoder', category: 'combinational', sequential: false, inputs: ['d0', 'd1', 'd2', 'd3'], outputs: ['y0', 'y1', 'valid'], defaultConfig: {} },
  COMPARATOR_1BIT: { type: 'COMPARATOR_1BIT', label: '1-Bit Comparator', category: 'combinational', sequential: false, inputs: ['a', 'b'], outputs: ['lt', 'eq', 'gt'], defaultConfig: {} },

  // Sequential Components
  SR_LATCH: { type: 'SR_LATCH', label: 'SR Latch', category: 'sequential', sequential: true, inputs: ['s', 'r'], outputs: ['q', 'qbar'], defaultConfig: {} },
  SR_FF: { type: 'SR_FF', label: 'SR Flip-Flop', category: 'sequential', sequential: true, inputs: ['s', 'r', 'clk', 'preset', 'reset'], outputs: ['q', 'qbar'], defaultConfig: {} },
  D_FF: { type: 'D_FF', label: 'D Flip-Flop', category: 'sequential', sequential: true, inputs: ['d', 'clk', 'preset', 'reset'], outputs: ['q', 'qbar'], defaultConfig: {} },
  JK_FF: { type: 'JK_FF', label: 'JK Flip-Flop', category: 'sequential', sequential: true, inputs: ['j', 'k', 'clk', 'preset', 'reset'], outputs: ['q', 'qbar'], defaultConfig: {} },
  T_FF: { type: 'T_FF', label: 'T Flip-Flop', category: 'sequential', sequential: true, inputs: ['t', 'clk', 'preset', 'reset'], outputs: ['q', 'qbar'], defaultConfig: {} },
  REGISTER_PIPO: { type: 'REGISTER_PIPO', label: '4-Bit PIPO Register', category: 'sequential', sequential: true, inputs: ['d0', 'd1', 'd2', 'd3', 'clk', 'reset'], outputs: ['q0', 'q1', 'q2', 'q3'], defaultConfig: {} },
  SHIFT_SISO: { type: 'SHIFT_SISO', label: '4-Bit SISO Register', category: 'sequential', sequential: true, inputs: ['sin', 'clk', 'reset'], outputs: ['sout'], defaultConfig: {} },
  SHIFT_SIPO: { type: 'SHIFT_SIPO', label: '4-Bit SIPO Register', category: 'sequential', sequential: true, inputs: ['sin', 'clk', 'reset'], outputs: ['q0', 'q1', 'q2', 'q3'], defaultConfig: {} },
  SHIFT_PISO: { type: 'SHIFT_PISO', label: '4-Bit PISO Register', category: 'sequential', sequential: true, inputs: ['d0', 'd1', 'd2', 'd3', 'load', 'clk', 'reset'], outputs: ['sout'], defaultConfig: {} },
  RING_COUNTER: { type: 'RING_COUNTER', label: '4-Bit Ring Counter', category: 'sequential', sequential: true, inputs: ['clk', 'reset'], outputs: ['q0', 'q1', 'q2', 'q3'], defaultConfig: {} },
  JOHNSON_COUNTER: { type: 'JOHNSON_COUNTER', label: '4-Bit Johnson Counter', category: 'sequential', sequential: true, inputs: ['clk', 'reset'], outputs: ['q0', 'q1', 'q2', 'q3'], defaultConfig: {} },
  COUNTER_MOD_N: { type: 'COUNTER_MOD_N', label: 'Mod-N Counter', category: 'sequential', sequential: true, inputs: ['clk', 'reset'], outputs: ['q0', 'q1', 'q2', 'q3', 'tc'], defaultConfig: { mod: 10 } },
};

export const COMPONENT_CATEGORIES = [
  { id: 'io', label: 'Inputs & Outputs' },
  { id: 'gates', label: 'Basic Gates' },
  { id: 'combinational', label: 'Combinational' },
  { id: 'sequential', label: 'Sequential' },
];
