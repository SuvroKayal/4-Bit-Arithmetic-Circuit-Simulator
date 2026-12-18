export const bit = (value) => (Number(value) ? 1 : 0);
export const bits = (value) => [3, 2, 1, 0].map((i) => (Number(value) >> i) & 1);

export function fullAdderGates(a, b, cin) {
  const aB = bit(a);
  const bB = bit(b);
  const cinB = bit(cin);
  const xor1 = aB ^ bB;
  const sum = xor1 ^ cinB;
  const and1 = aB & bB;
  const and2 = xor1 & cinB;
  const cout = and1 | and2;
  return { xor1, and1, and2, sum, cout };
}

export function fullAdder(a, b, cin) {
  const { sum, cout } = fullAdderGates(a, b, cin);
  return { sum, cout };
}

export function fullSubtractorGates(a, b, bin) {
  const aB = bit(a);
  const bB = bit(b);
  const binB = bit(bin);
  const xor1 = aB ^ bB;
  const difference = xor1 ^ binB;
  const notA = 1 - aB;
  const notXor1 = 1 - xor1;
  const and1 = notA & bB;
  const and2 = notXor1 & binB;
  const bout = and1 | and2;
  return { xor1, notA, notXor1, and1, and2, difference, bout };
}

export function fullSubtractor(a, b, bin) {
  const { difference, bout } = fullSubtractorGates(a, b, bin);
  return { difference, bout };
}

export function simulateMux(input) {
  const d = [0, 1, 2, 3].map((i) => bit(input[`d${i}`]));
  const s0 = bit(input.s0);
  const s1 = bit(input.s1);
  const selected = s1 * 2 + s0;
  return {
    inputs: { d0: d[0], d1: d[1], d2: d[2], d3: d[3], s0, s1 },
    outputs: { y: d[selected] },
    steps: [`S1S0 = ${s1}${s0}`, `The selector points to D${selected}.`, `Y = D${selected} = ${d[selected]}.`],
    selected,
  };
}

export function simulateFullAdder(input) {
  const a = bit(input.a);
  const b = bit(input.b);
  const cin = bit(input.cin);
  const gates = fullAdderGates(a, b, cin);
  const result = { sum: gates.sum, cout: gates.cout };
  return {
    inputs: { a, b, cin },
    outputs: result,
    gates,
    steps: [
      `XOR1: A ⊕ B = ${a} ⊕ ${b} = ${gates.xor1}`,
      `XOR2 (Sum): (A ⊕ B) ⊕ Cin = ${gates.xor1} ⊕ ${cin} = ${result.sum}`,
      `AND1 (A·B) = ${gates.and1}, AND2 ((A⊕B)·Cin) = ${gates.and2}`,
      `OR (Cout): ${gates.and1} + ${gates.and2} = ${result.cout}.`,
    ],
  };
}

export function simulateAdder4(input) {
  const a = Number(input.a) & 15;
  const b = Number(input.b) & 15;
  const cin = bit(input.cin);
  let carry = cin;
  const stages = [];
  for (let i = 0; i < 4; i += 1) {
    const aBit = (a >> i) & 1;
    const bBit = (b >> i) & 1;
    const gates = fullAdderGates(aBit, bBit, carry);
    stages.push({ bit: i, a: aBit, b: bBit, carryIn: carry, sum: gates.sum, carryOut: gates.cout, gates });
    carry = gates.cout;
  }
  const result = (a + b + cin) & 15;
  return {
    inputs: { a, b, cin },
    outputs: { sum: result, cout: carry },
    stages,
    steps: [
      `${a.toString(2).padStart(4, '0')} + ${b.toString(2).padStart(4, '0')} + Cin ${cin}`,
      ...stages.map((s) => `Stage ${s.bit}: ${s.a} + ${s.b} + carry ${s.carryIn} → sum ${s.sum}, carry ${s.carryOut}`),
      `Result = ${result.toString(2).padStart(4, '0')} with final carry ${carry}.`,
    ],
  };
}

export function simulateFullSubtractor(input) {
  const a = bit(input.a);
  const b = bit(input.b);
  const bin = bit(input.bin);
  const gates = fullSubtractorGates(a, b, bin);
  const result = { difference: gates.difference, bout: gates.bout };
  return {
    inputs: { a, b, bin },
    outputs: result,
    gates,
    steps: [
      `XOR1: A ⊕ B = ${a} ⊕ ${b} = ${gates.xor1}`,
      `XOR2 (Diff): (A ⊕ B) ⊕ Bin = ${gates.xor1} ⊕ ${bin} = ${result.difference}`,
      `AND1 (~A·B) = ${gates.and1}, AND2 (~(A⊕B)·Bin) = ${gates.and2}`,
      `OR (Bout): ${gates.and1} + ${gates.and2} = ${result.bout}.`,
    ],
  };
}

export function simulateSubtractor4(input) {
  const a = Number(input.a) & 15;
  const b = Number(input.b) & 15;
  let borrow = 0;
  const stages = [];
  for (let i = 0; i < 4; i += 1) {
    const aBit = (a >> i) & 1;
    const bBit = (b >> i) & 1;
    const gates = fullSubtractorGates(aBit, bBit, borrow);
    stages.push({
      bit: i,
      a: aBit,
      b: bBit,
      borrowIn: borrow,
      difference: gates.difference,
      borrowOut: gates.bout,
      gates,
    });
    borrow = gates.bout;
  }
  const difference = stages.reduce((value, stage) => value | (stage.difference << stage.bit), 0);
  return {
    inputs: { a, b },
    outputs: { difference, borrow, underflow: Boolean(borrow), twosComplement: difference },
    stages,
    steps: [
      `${a.toString(2).padStart(4, '0')} − ${b.toString(2).padStart(4, '0')}`,
      ...stages.map(
        (s) => `Stage ${s.bit}: ${s.a} − ${s.b} − borrow ${s.borrowIn} → difference ${s.difference}, borrow ${s.borrowOut}`
      ),
      `Borrow / underflow = ${borrow ? 'yes' : 'no'}.`,
      `The 4-bit two's-complement representation is ${difference.toString(2).padStart(4, '0')}.`,
    ],
  };
}

export function simulateArithmetic(input) {
  const a = Number(input.a) & 15;
  const b = Number(input.b) & 15;
  const operation = input.operation || 'add';

  let modeCode = '00';
  let yBus = b;
  let cin = 0;
  let flagLabel = 'carry / overflow';

  if (operation === 'sub') {
    modeCode = '01';
    yBus = (~b) & 15;
    cin = 1;
    flagLabel = 'borrow / underflow';
  } else if (operation === 'inc') {
    modeCode = '10';
    yBus = 0;
    cin = 1;
    flagLabel = 'carry / overflow';
  } else if (operation === 'dec') {
    modeCode = '11';
    yBus = 15;
    cin = 0;
    flagLabel = 'borrow / underflow';
  }

  let carry = cin;
  const stages = [];
  for (let i = 0; i < 4; i += 1) {
    const aBit = (a >> i) & 1;
    const yBit = (yBus >> i) & 1;
    const gates = fullAdderGates(aBit, yBit, carry);
    stages.push({ bit: i, a: aBit, y: yBit, carryIn: carry, sum: gates.sum, carryOut: gates.cout, gates });
    carry = gates.cout;
  }

  const result = stages.reduce((acc, s) => acc | (s.sum << s.bit), 0);
  const carryOut = carry;
  const isSubMode = operation === 'sub' || operation === 'dec';
  const borrow = isSubMode ? (carryOut === 0 ? 1 : 0) : 0;
  const flag = isSubMode ? borrow : carryOut;

  let steps = [];
  if (operation === 'add') {
    steps = [
      `Selector 00 (A + B): Operand MUX passes B = ${b.toString(2).padStart(4, '0')}, Cin MUX = 0.`,
      `4-bit Adder computes ${a.toString(2).padStart(4, '0')} + ${yBus.toString(2).padStart(4, '0')} + 0 = ${result.toString(2).padStart(4, '0')} (${result}).`,
      `Carry / overflow = ${flag ? 'yes (Cout = 1)' : 'no (Cout = 0)'}.`,
    ];
  } else if (operation === 'sub') {
    steps = [
      `Selector 01 (A − B = A + NOT(B) + 1): Operand MUX passes ~B = ${yBus.toString(2).padStart(4, '0')}, Cin MUX = 1.`,
      `4-bit Adder computes ${a.toString(2).padStart(4, '0')} + ${yBus.toString(2).padStart(4, '0')} + 1 = ${result.toString(2).padStart(4, '0')} (Cout = ${carryOut}).`,
      `Result = ${result.toString(2).padStart(4, '0')} (${result}). Borrow / underflow = ${flag ? 'yes (A < B, Cout = 0)' : 'no (A ≥ B, Cout = 1)'}.`,
    ];
  } else if (operation === 'inc') {
    steps = [
      `Selector 10 (A + 1): Operand MUX passes 0000, Cin MUX = 1.`,
      `4-bit Adder computes ${a.toString(2).padStart(4, '0')} + 0000 + 1 = ${result.toString(2).padStart(4, '0')} (${result}).`,
      `Carry / overflow = ${flag ? 'yes (Cout = 1)' : 'no (Cout = 0)'}.`,
    ];
  } else {
    steps = [
      `Selector 11 (A − 1): Operand MUX passes 1111 (two's comp -1), Cin MUX = 0.`,
      `4-bit Adder computes ${a.toString(2).padStart(4, '0')} + 1111 + 0 = ${result.toString(2).padStart(4, '0')} (Cout = ${carryOut}).`,
      `Result = ${result.toString(2).padStart(4, '0')} (${result}). Borrow / underflow = ${flag ? 'yes (A < 1, Cout = 0)' : 'no (A ≥ 1, Cout = 1)'}.`,
    ];
  }

  return {
    inputs: { a, b, operation },
    outputs: { result, flag, flagLabel, carryOut, borrow },
    modeCode,
    operandMux: { yBus, cin, s1: Number(modeCode[0]), s0: Number(modeCode[1]) },
    stages,
    steps,
  };
}

export const engineMap = {
  'mux-4to1': simulateMux,
  'full-adder': simulateFullAdder,
  'adder-4bit': simulateAdder4,
  'full-subtractor': simulateFullSubtractor,
  'subtractor-4bit': simulateSubtractor4,
  'arithmetic-unit': simulateArithmetic,
};

export const defaultInputs = {
  'mux-4to1': { d0: 1, d1: 0, d2: 1, d3: 1, s0: 0, s1: 1 },
  'full-adder': { a: 1, b: 1, cin: 0 },
  'adder-4bit': { a: 9, b: 6, cin: 0 },
  'full-subtractor': { a: 0, b: 1, bin: 0 },
  'subtractor-4bit': { a: 3, b: 8 },
  'arithmetic-unit': { a: 9, b: 6, operation: 'sub' },
};

const product = (keys) => {
  let rows = [{}];
  keys.forEach((key) => {
    rows = rows.flatMap((row) => [0, 1].map((value) => ({ ...row, [key]: value })));
  });
  return rows;
};
const fourBitRange = Array.from({ length: 16 }, (_, value) => value);

export function truthTableFor(id) {
  if (id === 'mux-4to1') return product(['d0', 'd1', 'd2', 'd3', 's0', 's1']).map((input) => ({ input, output: engineMap[id](input).outputs }));
  if (id === 'full-adder') return product(['a', 'b', 'cin']).map((input) => ({ input, output: engineMap[id](input).outputs }));
  if (id === 'full-subtractor') return product(['a', 'b', 'bin']).map((input) => ({ input, output: engineMap[id](input).outputs }));
  if (id === 'adder-4bit')
    return [0, 1].flatMap((cin) =>
      fourBitRange.flatMap((a) =>
        fourBitRange.map((b) => {
          const input = { a, b, cin };
          return { input, output: engineMap[id](input).outputs };
        })
      )
    );
  if (id === 'subtractor-4bit')
    return fourBitRange.flatMap((a) =>
      fourBitRange.map((b) => {
        const input = { a, b };
        return { input, output: engineMap[id](input).outputs };
      })
    );
  if (id === 'arithmetic-unit')
    return fourBitRange.flatMap((a) =>
      fourBitRange.flatMap((b) =>
        ['add', 'sub', 'inc', 'dec'].map((operation) => {
          const input = { a, b, operation };
          return { input, output: engineMap[id](input).outputs };
        })
      )
    );
  return [];
}
