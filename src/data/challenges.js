export const challenges = [
  // 1. 4:1 Multiplexer
  {
    id: 'mux-1',
    circuitId: 'mux-4to1',
    difficulty: 'Foundations',
    description: 'Configure the 4:1 Multiplexer so output Y = 1 while selecting channel D0 (S1=0, S0=0).',
    targetOutputs: { y: 1 },
    inputConstraints: { s1: 0, s0: 0 },
    hint: 'Set S1=0 and S0=0 to select D0, then set D0=1.',
    explanation: 'When S1S0 = 00, the multiplexer routes D0 directly to Y, so setting D0=1 produces Y=1.',
  },
  {
    id: 'mux-2',
    circuitId: 'mux-4to1',
    difficulty: 'Intermediate',
    description: 'Route data channel D2 to output Y with Y = 0, while keeping D0 = 1 and D3 = 1.',
    targetOutputs: { y: 0 },
    inputConstraints: { s1: 1, s0: 0, d0: 1, d3: 1 },
    hint: 'S1S0 = 10 selects D2. Set D2 = 0 so Y outputs 0 even though D0 and D3 are 1.',
    explanation: 'The selector S1S0=10 isolates channel D2; unselected high inputs on D0 and D3 are ignored.',
  },
  {
    id: 'mux-3',
    circuitId: 'mux-4to1',
    difficulty: 'Intermediate',
    description: 'Select channel D3 (S1=1, S0=1) and produce output Y = 1.',
    targetOutputs: { y: 1 },
    inputConstraints: { s1: 1, s0: 1 },
    hint: 'Set both selector bits S1 and S0 to 1, and set D3 = 1.',
    explanation: 'S1S0 = 11 encodes index 3, connecting D3 to Y.',
  },

  // 2. Full Adder
  {
    id: 'fa-1',
    circuitId: 'full-adder',
    difficulty: 'Foundations',
    description: 'Set inputs so the Full Adder produces Sum = 0 and Cout = 1.',
    targetOutputs: { sum: 0, cout: 1 },
    inputConstraints: {},
    hint: 'Exactly two of the three inputs (A, B, Cin) must be 1.',
    explanation: 'Adding two 1s and one 0 gives binary 10 (decimal 2): Sum = 0 and Carry-out = 1.',
  },
  {
    id: 'fa-2',
    circuitId: 'full-adder',
    difficulty: 'Foundations',
    description: 'With Cin = 1, configure A and B so both Sum = 1 and Cout = 1.',
    targetOutputs: { sum: 1, cout: 1 },
    inputConstraints: { cin: 1 },
    hint: 'All three inputs must equal 1 to get decimal 3 (binary 11).',
    explanation: '1 + 1 + 1 = 3 in decimal, which is binary 11 (Sum = 1, Cout = 1).',
  },
  {
    id: 'fa-3',
    circuitId: 'full-adder',
    difficulty: 'Intermediate',
    description: 'Produce Sum = 1 and Cout = 0 while A = 1.',
    targetOutputs: { sum: 1, cout: 0 },
    inputConstraints: { a: 1 },
    hint: 'Keep B = 0 and Cin = 0 so the total sum is 1.',
    explanation: '1 + 0 + 0 = 1, producing Sum = 1 with no outgoing carry (Cout = 0).',
  },

  // 3. 4-bit Adder
  {
    id: 'add4-1',
    circuitId: 'adder-4bit',
    difficulty: 'Foundations',
    description: 'Add two 4-bit numbers with Cin = 0 to produce Sum = 15 (1111) and Cout = 0.',
    targetOutputs: { sum: 15, cout: 0 },
    inputConstraints: { cin: 0 },
    hint: 'Try any pair A + B = 15, such as A = 9 (1001) and B = 6 (0110).',
    explanation: '15 is the maximum value representable in 4 unsigned bits, so Cout stays 0.',
  },
  {
    id: 'add4-2',
    circuitId: 'adder-4bit',
    difficulty: 'Intermediate',
    description: 'Trigger an unsigned overflow so Sum = 0 (0000) and Cout = 1 with Cin = 0.',
    targetOutputs: { sum: 0, cout: 1 },
    inputConstraints: { cin: 0 },
    hint: 'Choose A and B such that A + B = 16, for example A = 15 (1111) and B = 1 (0001).',
    explanation: 'A + B = 16 wraps the 4-bit sum to 0000 and sets Carry-out Cout = 1.',
  },
  {
    id: 'add4-3',
    circuitId: 'adder-4bit',
    difficulty: 'Challenge',
    description: 'With Cin = 1 and A = 15 (1111), choose B to obtain Sum = 3 (0011) and Cout = 1.',
    targetOutputs: { sum: 3, cout: 1 },
    inputConstraints: { a: 15, cin: 1 },
    hint: '15 + B + 1 = 16 + B. You need 16 + B = 19, so B = 3 (0011).',
    explanation: '15 + 3 + 1 = 19 = 16 + 3: the 4-bit sum is 0011 (3) and Cout = 1.',
  },

  // 4. Full Subtractor
  {
    id: 'fs-1',
    circuitId: 'full-subtractor',
    difficulty: 'Foundations',
    description: 'Find inputs with Bin = 0 that produce Difference = 1 and Borrow-out Bout = 1.',
    targetOutputs: { difference: 1, bout: 1 },
    inputConstraints: { bin: 0 },
    hint: 'Subtracting 1 from 0 (A = 0, B = 1) requires borrowing.',
    explanation: '0 − 1 − 0 borrows 2 from the next bit, yielding Difference = 1 and Bout = 1.',
  },
  {
    id: 'fs-2',
    circuitId: 'full-subtractor',
    difficulty: 'Intermediate',
    description: 'With A = 1 and Bin = 1, set B so that Bout = 1 and Difference = 1.',
    targetOutputs: { difference: 1, bout: 1 },
    inputConstraints: { a: 1, bin: 1 },
    hint: 'Try B = 1: 1 − 1 − 1 = −1.',
    explanation: '1 − 1 − 1 = −1 requires a borrow (Bout = 1) and leaves Difference = 1.',
  },
  {
    id: 'fs-3',
    circuitId: 'full-subtractor',
    difficulty: 'Foundations',
    description: 'Set inputs with B = 1 and Bin = 0 so that Difference = 0 and Bout = 0.',
    targetOutputs: { difference: 0, bout: 0 },
    inputConstraints: { b: 1, bin: 0 },
    hint: 'Set A = 1 so 1 − 1 = 0.',
    explanation: '1 − 1 − 0 = 0 with no borrow needed.',
  },

  // 5. 4-bit Subtractor
  {
    id: 'sub4-1',
    circuitId: 'subtractor-4bit',
    difficulty: 'Foundations',
    description: 'Subtract B from A = 8 (1000) to obtain Difference = 5 (0101) with Borrow = 0.',
    targetOutputs: { difference: 5, borrow: 0 },
    inputConstraints: { a: 8 },
    hint: '8 − B = 5 means B = 3 (0011).',
    explanation: '8 − 3 = 5 (0101) with no underflow, so Borrow = 0.',
  },
  {
    id: 'sub4-2',
    circuitId: 'subtractor-4bit',
    difficulty: 'Intermediate',
    description: 'Demonstrate unsigned underflow: with A = 3 (0011), choose B to get Difference = 11 (1011) and Borrow = 1.',
    targetOutputs: { difference: 11, borrow: 1 },
    inputConstraints: { a: 3 },
    hint: '3 − 8 wraps modulo 16 to 11 (1011) and sets Borrow = 1.',
    explanation: 'Since 3 < 8, Borrow = 1 and the 4-bit two’s-complement difference is (3 − 8 + 16) = 11 (1011).',
  },
  {
    id: 'sub4-3',
    circuitId: 'subtractor-4bit',
    difficulty: 'Challenge',
    description: 'With A = 0 (0000), choose B to produce Difference = 15 (1111) and Borrow = 1.',
    targetOutputs: { difference: 15, borrow: 1 },
    inputConstraints: { a: 0 },
    hint: 'Subtracting 1 from 0 wraps to 15 (1111) with Borrow = 1.',
    explanation: '0 − 1 = −1 ≡ 15 (mod 16), with Borrow = 1 indicating underflow.',
  },

  // 6. 4-bit Arithmetic Unit
  {
    id: 'alu-1',
    circuitId: 'arithmetic-unit',
    difficulty: 'Foundations',
    description: 'Set selector to Subtract (01) and compute A − B = 4 (0100) with Flag = 0 when A = 10 (1010).',
    targetOutputs: { result: 4, flag: 0 },
    inputConstraints: { operation: 'sub', a: 10 },
    hint: 'Select mode 01 (A − B) and set B = 6 (0110).',
    explanation: 'In mode 01, the Operand-B MUX passes ~B = 1001 with Cin = 1: 10 + (~6) + 1 = 4 (0100), Flag = 0.',
  },
  {
    id: 'alu-2',
    circuitId: 'arithmetic-unit',
    difficulty: 'Intermediate',
    description: 'Use Increment mode (10) to wrap Result = 0 (0000) and set Carry/Overflow Flag = 1.',
    targetOutputs: { result: 0, flag: 1 },
    inputConstraints: { operation: 'inc' },
    hint: 'Set A = 15 (1111) in mode 10 (A + 1).',
    explanation: '15 + 1 = 16 wraps the 4-bit result bus to 0000 and sets Carry/Overflow Flag = 1.',
  },
  {
    id: 'alu-3',
    circuitId: 'arithmetic-unit',
    difficulty: 'Challenge',
    description: 'Use Decrement mode (11) to trigger underflow: Result = 15 (1111) and Borrow/Underflow Flag = 1.',
    targetOutputs: { result: 15, flag: 1 },
    inputConstraints: { operation: 'dec' },
    hint: 'Set A = 0 (0000) in mode 11 (A − 1).',
    explanation: 'In mode 11, 0 − 1 underflows to 1111 (15) and sets Borrow/Underflow Flag = 1.',
  },
];

export function getChallengesForCircuit(circuitId) {
  return challenges.filter((c) => c.circuitId === circuitId);
}

export function validateChallengeResult(challenge, simResult) {
  if (!simResult?.inputs || !simResult?.outputs) {
    return { passed: false, reason: 'Simulation output is unavailable.' };
  }

  for (const [key, expected] of Object.entries(challenge.inputConstraints || {})) {
    if (simResult.inputs[key] !== expected) {
      const label = key === 'operation' ? 'Operation mode' : key.toUpperCase();
      return {
        passed: false,
        reason: `Constraint not met: ${label} must be ${expected} (currently ${simResult.inputs[key]}).`,
      };
    }
  }

  for (const [key, expected] of Object.entries(challenge.targetOutputs || {})) {
    if (simResult.outputs[key] !== expected) {
      return {
        passed: false,
        reason: `Target output not met: expected ${key} = ${expected}, got ${simResult.outputs[key]}.`,
      };
    }
  }

  return { passed: true, reason: challenge.explanation };
}
