# LUMEN Circuit Specifications

All six circuits are implemented identically in `backend/app/circuits/` (authoritative backend) and `src/circuitEngine.js` (client truth-table & offline fallback).

## 1. 4:1 Multiplexer (`mux-4to1`)
- **Inputs:** `d0, d1, d2, d3, s0, s1` (each `0` or `1`)
- **Output:** `y` (`0` or `1`), `selected` (`0..3`)
- **Equation:** `Y = D0·S1′·S0′ + D1·S1′·S0 + D2·S1·S0′ + D3·S1·S0`
- **Truth Table:** 64 rows ($2^6$)

## 2. Full Adder (`full-adder`)
- **Inputs:** `a, b, cin` (each `0` or `1`)
- **Outputs:** `sum`, `cout`
- **Equations:**
  - `Sum = A ⊕ B ⊕ Cin`
  - `Cout = (A · B) + (A · Cin) + (B · Cin)`
- **Truth Table:** 8 rows ($2^3$)

## 3. 4-bit Adder (`adder-4bit`)
- **Inputs:** `a` (`0..15`), `b` (`0..15`), `cin` (`0` or `1`)
- **Outputs:** `sum` (`0..15`), `cout` (`0` or `1`), `stages` (4 ripple-carry stages)
- **Behavior:** Ripples carry from bit 0 (`Cin`) through bit 3 (`Cout`).
- **Truth Table:** 512 rows ($16 \times 16 \times 2$)

## 4. Full Subtractor (`full-subtractor`)
- **Inputs:** `a, b, bin` (each `0` or `1`)
- **Outputs:** `difference`, `bout`
- **Equations:**
  - `Difference = A ⊕ B ⊕ Bin`
  - `Bout = (~A · B) + (~A · Bin) + (B · Bin)`
- **Truth Table:** 8 rows ($2^3$)

## 5. 4-bit Subtractor (`subtractor-4bit`)
- **Inputs:** `a` (`0..15`), `b` (`0..15`)
- **Outputs:** `difference` (`0..15`, modulo-16), `borrow` (`1` if `A < B`, else `0`), `underflow` (`boolean`), `twosComplement` (`0..15`), `stages` (4 ripple-borrow stages)
- **Conventions:** Unsigned subtraction with explicit borrow/underflow; `difference` matches the 4-bit two's-complement wrap-around value.
- **Truth Table:** 256 rows ($16 \times 16$)

## 6. 4-bit Arithmetic Unit (`arithmetic-unit`)
- **Inputs:** `a` (`0..15`), `b` (`0..15`), `operation` (`add` | `sub` | `inc` | `dec`)
- **Selector Mapping:**
  - `00` (`add`): `A + B`, flag = carry/overflow (`A + B > 15`)
  - `01` (`sub`): `A + NOT(B) + 1`, flag = borrow/underflow (`A < B`, i.e., `Cout = 0`)
  - `10` (`inc`): `A + 1`, flag = carry/overflow (`A == 15`)
  - `11` (`dec`): `A + NOT(1) + 1`, flag = borrow/underflow (`A == 0`)
- **Truth Table:** 64 rows ($16 \times 4$ with `b = 0`)
