function formatSignals(obj) {
  if (!obj || typeof obj !== 'object') return '—';
  return Object.entries(obj)
    .map(([k, v]) => `${k}=${v}`)
    .join(', ');
}

function getIntroTemplate(circuit, result) {
  const inp = result?.inputs || {};
  switch (circuit.id) {
    case 'mux-4to1':
      return `Welcome to the 4:1 Multiplexer lesson. With selector S1S0 = ${inp.s1}${inp.s0}, we will trace how the multiplexer chooses one of D0..D3 and routes it to Y.`;
    case 'full-adder':
      return `Welcome to the Full Adder lesson. Using A=${inp.a}, B=${inp.b}, and Cin=${inp.cin}, we will walk through the 5 logic gates that compute Sum and Carry-out.`;
    case 'adder-4bit':
      return `Welcome to the 4-bit Ripple-Carry Adder lesson. We will trace ${inp.a} (${inp.a.toString(2).padStart(4, '0')}) + ${inp.b} (${inp.b.toString(2).padStart(4, '0')}) + Cin(${inp.cin}) from Stage 0 (LSB) to Stage 3 (MSB).`;
    case 'full-subtractor':
      return `Welcome to the Full Subtractor lesson. Using A=${inp.a}, B=${inp.b}, and Bin=${inp.bin}, we will trace the 7 gates that compute Difference and Borrow-out.`;
    case 'subtractor-4bit':
      return `Welcome to the 4-bit Ripple-Borrow Subtractor lesson. We will trace ${inp.a} (${inp.a.toString(2).padStart(4, '0')}) − ${inp.b} (${inp.b.toString(2).padStart(4, '0')}) from Stage 0 (LSB) to Stage 3 (MSB).`;
    case 'arithmetic-unit':
      return `Welcome to the 4-bit Arithmetic Unit lesson. We will see how selector mode ${result.modeCode} (${inp.operation}) configures the Operand-B MUX, Carry-In MUX, and four Full-Adder stages.`;
    default:
      return `Welcome to the ${circuit.name} lesson.`;
  }
}

function getSummaryTemplate(circuit, result) {
  const o = result?.outputs || {};
  switch (circuit.id) {
    case 'mux-4to1':
      return `Lesson complete. Output Y = ${o.y} because selector S1S0 routed channel D${result.selected}.`;
    case 'full-adder':
      return `Lesson complete. Final outputs: Sum = ${o.sum}, Cout = ${o.cout}.`;
    case 'adder-4bit':
      return `Lesson complete. Final 4-bit Sum = ${o.sum.toString(2).padStart(4, '0')} (decimal ${o.sum}) with Carry-out Cout = ${o.cout}.`;
    case 'full-subtractor':
      return `Lesson complete. Final outputs: Difference = ${o.difference}, Bout = ${o.bout}.`;
    case 'subtractor-4bit':
      return `Lesson complete. Final 4-bit Difference = ${o.difference.toString(2).padStart(4, '0')} (decimal ${o.difference}) with Borrow = ${o.borrow}.`;
    case 'arithmetic-unit':
      return `Lesson complete. Result[3:0] = ${o.result.toString(2).padStart(4, '0')} (decimal ${o.result}) with ${o.flagLabel} = ${o.flag}.`;
    default:
      return 'Lesson complete.';
  }
}

function buildStepContent(circuitId, op) {
  const inputSummary = formatSignals(op.inputs);
  const outputEntries = Object.entries(op.output || {});
  const [primaryKey, primaryVal] = outputEntries[0] || ['output', 0];
  const expectedAnswer = String(primaryVal);

  let explanation = `Operation ${op.operationId} (${op.gateType}) receives ${inputSummary} and produces ${formatSignals(op.output)}.`;
  let prompt = `Given ${inputSummary}, what is the output value of ${primaryKey}?`;
  let hint = `Evaluate ${op.gateType} on ${inputSummary}.`;

  if (circuitId === 'mux-4to1') {
    explanation = `The 4:1 MUX decodes S1S0=${op.inputs.s1}${op.inputs.s0} to select D${op.output.selected}, passing ${primaryVal} to Y.`;
    prompt = `With S1=${op.inputs.s1}, S0=${op.inputs.s0}, and selected input = ${op.inputs[`d${op.output.selected}`]}, what is output Y?`;
    hint = `When S1S0 = ${op.inputs.s1}${op.inputs.s0}, Y equals D${op.output.selected}.`;
  } else if (op.gateType === 'XOR') {
    explanation = `XOR outputs 1 when its inputs differ and 0 when they match: ${op.expression}.`;
    prompt = `What does ${op.operationId} (XOR) output for ${inputSummary}?`;
    hint = 'XOR returns 1 if the two inputs are different, and 0 if they are the same.';
  } else if (op.gateType === 'AND') {
    explanation = `AND outputs 1 only when both inputs are 1: ${op.expression}.`;
    prompt = `What does ${op.operationId} (AND) output for ${inputSummary}?`;
    hint = 'AND returns 1 only when every input is 1.';
  } else if (op.gateType === 'OR') {
    explanation = `OR combines the product terms and outputs 1 if either input is 1: ${op.expression}.`;
    prompt = `What does ${op.operationId} (OR) output for ${inputSummary}?`;
    hint = 'OR returns 1 if at least one input is 1.';
  } else if (op.gateType === 'NOT') {
    explanation = `The NOT inverter complements its input bit: ${op.expression}.`;
    prompt = `What does ${op.operationId} (NOT) output for ${inputSummary}?`;
    hint = 'NOT flips 0 to 1 and 1 to 0.';
  } else if (op.gateType === 'FA') {
    const isCarry = primaryKey === 'carryOut';
    explanation = isCarry
      ? `In ${op.stage}, the Full Adder computes outgoing carry: ${op.expression}.`
      : `In ${op.stage}, the Full Adder computes bit sum: ${op.expression}.`;
    prompt = isCarry
      ? `In ${op.stage} (a=${op.inputs.a}, b/y=${op.inputs.b ?? op.inputs.y}, carryIn=${op.inputs.carryIn}), what is carryOut?`
      : `In ${op.stage} (a=${op.inputs.a}, b/y=${op.inputs.b ?? op.inputs.y}, carryIn=${op.inputs.carryIn}), what is sum?`;
    hint = isCarry
      ? 'CarryOut is 1 when at least two of (a, b/y, carryIn) are 1.'
      : 'Sum is (a XOR b/y XOR carryIn).';
  } else if (op.gateType === 'FS') {
    const isBorrow = primaryKey === 'borrowOut';
    explanation = isBorrow
      ? `In ${op.stage}, the Full Subtractor computes outgoing borrow: ${op.expression}.`
      : `In ${op.stage}, the Full Subtractor computes bit difference: ${op.expression}.`;
    prompt = isBorrow
      ? `In ${op.stage} (a=${op.inputs.a}, b=${op.inputs.b}, borrowIn=${op.inputs.borrowIn}), what is borrowOut?`
      : `In ${op.stage} (a=${op.inputs.a}, b=${op.inputs.b}, borrowIn=${op.inputs.borrowIn}), what is difference?`;
    hint = isBorrow
      ? 'BorrowOut is 1 when a < (b + borrowIn).'
      : 'Difference is (a XOR b XOR borrowIn).';
  } else if (op.operationId === 'alu-mux-b') {
    explanation = `The Operand-B MUX selects the second 4-bit operand for mode ${op.inputs.operation}: ${op.expression}.`;
    prompt = `What decimal value (0–15) does Operand-B MUX output on Y[3:0] for mode '${op.inputs.operation}' (B=${op.inputs.b})?`;
    hint = '00 passes B, 01 passes ~B (15 - B), 10 passes 0, 11 passes 15.';
  } else if (op.operationId === 'alu-mux-cin') {
    explanation = `The Carry-In MUX sets the initial Cin for Stage 0: ${op.expression}.`;
    prompt = `What Carry-in (0 or 1) does Carry-In MUX provide for mode '${op.inputs.operation}'?`;
    hint = 'Modes sub (01) and inc (10) inject Cin=1; add (00) and dec (11) use Cin=0.';
  }

  const answerChoices =
    op.operationId === 'alu-mux-b' ? null : ['0', '1'];

  return {
    operation: op,
    explanation,
    question: {
      prompt,
      expectedAnswer,
      answerChoices,
      hint,
      answerExplanation: `${op.expression} → ${primaryKey} = ${expectedAnswer}.`,
    },
  };
}

export function createLessonPlan(circuit, result) {
  const ops = Array.isArray(result?.operationMap) ? result.operationMap : [];
  if (!circuit || ops.length === 0) return null;

  return {
    circuitId: circuit.id,
    circuitName: circuit.name,
    intro: getIntroTemplate(circuit, result),
    steps: ops.map((op) => buildStepContent(circuit.id, op)),
    summary: getSummaryTemplate(circuit, result),
  };
}
