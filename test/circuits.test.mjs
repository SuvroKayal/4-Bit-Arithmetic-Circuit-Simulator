import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fullAdder,
  fullSubtractor,
  simulateMux,
  simulateFullAdder,
  simulateAdder4,
  simulateFullSubtractor,
  simulateSubtractor4,
  simulateArithmetic,
  truthTableFor,
} from '../src/circuitEngine.js';

test('4:1 MUX verifies all 64 input combinations', () => {
  const rows = truthTableFor('mux-4to1');
  assert.equal(rows.length, 64);
  for (const { input, output } of rows) {
    const sel = (input.s1 << 1) | input.s0;
    const expected = input[`d${sel}`];
    assert.equal(output.y, expected);
    assert.equal(simulateMux(input).outputs.y, expected);
  }
});

test('Full Adder verifies all 8 input combinations', () => {
  const rows = truthTableFor('full-adder');
  assert.equal(rows.length, 8);
  for (const { input, output } of rows) {
    const total = input.a + input.b + input.cin;
    assert.deepEqual(output, { sum: total & 1, cout: total >= 2 ? 1 : 0 });
    assert.deepEqual(fullAdder(input.a, input.b, input.cin), output);
    assert.deepEqual(simulateFullAdder(input).outputs, output);
  }
});

test('4-bit Adder verifies all 512 input combinations (16 x 16 x 2)', () => {
  const rows = truthTableFor('adder-4bit');
  assert.equal(rows.length, 512);
  for (const { input, output } of rows) {
    const total = input.a + input.b + input.cin;
    assert.deepEqual(output, { sum: total & 15, cout: total > 15 ? 1 : 0 });
    const sim = simulateAdder4(input);
    assert.deepEqual(sim.outputs, output);
    assert.equal(sim.stages.length, 4);
  }
});

test('Full Subtractor verifies all 8 input combinations', () => {
  const rows = truthTableFor('full-subtractor');
  assert.equal(rows.length, 8);
  for (const { input, output } of rows) {
    const diff = input.a - input.b - input.bin;
    assert.deepEqual(output, {
      difference: ((diff % 2) + 2) % 2,
      bout: diff < 0 ? 1 : 0,
    });
    assert.deepEqual(fullSubtractor(input.a, input.b, input.bin), output);
    assert.deepEqual(simulateFullSubtractor(input).outputs, output);
  }
});

test('4-bit Subtractor verifies all 256 combinations and key edge cases', () => {
  const rows = truthTableFor('subtractor-4bit');
  assert.equal(rows.length, 256);
  for (const { input, output } of rows) {
    const diff = input.a - input.b;
    const expectedDiff = ((diff % 16) + 16) % 16;
    const expectedBorrow = diff < 0 ? 1 : 0;
    assert.deepEqual(output, {
      difference: expectedDiff,
      borrow: expectedBorrow,
      underflow: Boolean(expectedBorrow),
      twosComplement: expectedDiff,
    });
  }

  assert.deepEqual(simulateSubtractor4({ a: 0, b: 0 }).outputs, {
    difference: 0,
    borrow: 0,
    underflow: false,
    twosComplement: 0,
  });
  assert.deepEqual(simulateSubtractor4({ a: 0, b: 1 }).outputs, {
    difference: 15,
    borrow: 1,
    underflow: true,
    twosComplement: 15,
  });
  assert.deepEqual(simulateSubtractor4({ a: 15, b: 0 }).outputs, {
    difference: 15,
    borrow: 0,
    underflow: false,
    twosComplement: 15,
  });
  assert.deepEqual(simulateSubtractor4({ a: 15, b: 15 }).outputs, {
    difference: 0,
    borrow: 0,
    underflow: false,
    twosComplement: 0,
  });
  assert.deepEqual(simulateSubtractor4({ a: 8, b: 3 }).outputs, {
    difference: 5,
    borrow: 0,
    underflow: false,
    twosComplement: 5,
  });
  assert.deepEqual(simulateSubtractor4({ a: 3, b: 8 }).outputs, {
    difference: 11,
    borrow: 1,
    underflow: true,
    twosComplement: 11,
  });
  assert.deepEqual(
    simulateSubtractor4({ a: 3, b: 8 }).stages.map((s) => s.borrowOut),
    [0, 0, 0, 1]
  );
});

test('4-bit Arithmetic Unit verifies all 4 operations and A + NOT(B) + 1 subtraction', () => {
  for (let a = 0; a < 16; a += 1) {
    for (let b = 0; b < 16; b += 1) {
      const addRes = simulateArithmetic({ a, b, operation: 'add' });
      assert.equal(addRes.outputs.result, (a + b) & 15);
      assert.equal(addRes.outputs.flag, a + b > 15 ? 1 : 0);

      const subRes = simulateArithmetic({ a, b, operation: 'sub' });
      assert.equal(subRes.outputs.result, (a + ((~b) & 15) + 1) & 15);
      assert.equal(subRes.outputs.flag, a < b ? 1 : 0);
      assert.ok(subRes.steps.some((step) => step.includes('A + NOT(B) + 1')));
    }
    const incRes = simulateArithmetic({ a, b: 0, operation: 'inc' });
    assert.equal(incRes.outputs.result, (a + 1) & 15);
    assert.equal(incRes.outputs.flag, a === 15 ? 1 : 0);

    const decRes = simulateArithmetic({ a, b: 0, operation: 'dec' });
    assert.equal(decRes.outputs.result, (a + 15) & 15);
    assert.equal(decRes.outputs.flag, a === 0 ? 1 : 0);
  }
  const rows = truthTableFor('arithmetic-unit');
  assert.equal(rows.length, 1024);
  const seen = new Set();
  for (const { input, output } of rows) {
    seen.add(`${input.a}:${input.b}:${input.operation}`);
    if (input.operation === 'add') {
      assert.equal(output.result, (input.a + input.b) & 15);
      assert.equal(output.flag, input.a + input.b > 15 ? 1 : 0);
    } else if (input.operation === 'sub') {
      assert.equal(output.result, (input.a - input.b) & 15);
      assert.equal(output.flag, input.a < input.b ? 1 : 0);
    } else if (input.operation === 'inc') {
      assert.equal(output.result, (input.a + 1) & 15);
      assert.equal(output.flag, input.a === 15 ? 1 : 0);
    } else {
      assert.equal(output.result, (input.a - 1) & 15);
      assert.equal(output.flag, input.a === 0 ? 1 : 0);
    }
  }
  assert.equal(seen.size, 1024);
});
