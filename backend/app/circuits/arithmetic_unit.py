from app.circuits.full_adder import full_adder_gates


def simulate_arithmetic_unit(inputs: dict) -> dict:
    a = int(inputs["a"]) & 15
    b = int(inputs["b"]) & 15
    operation = inputs.get("operation", "add")

    if operation == "add":
        mode_code = "00"
        y_bus = b
        cin = 0
        flag_label = "carry / overflow"
    elif operation == "sub":
        mode_code = "01"
        y_bus = (~b) & 15
        cin = 1
        flag_label = "borrow / underflow"
    elif operation == "inc":
        mode_code = "10"
        y_bus = 0
        cin = 1
        flag_label = "carry / overflow"
    else:
        mode_code = "11"
        y_bus = 15
        cin = 0
        flag_label = "borrow / underflow"

    carry = cin
    stages = []
    for i in range(4):
        a_bit = (a >> i) & 1
        y_bit = (y_bus >> i) & 1
        gates = full_adder_gates(a_bit, y_bit, carry)
        stages.append(
            {
                "bit": i,
                "a": a_bit,
                "y": y_bit,
                "carryIn": carry,
                "sum": gates["sum"],
                "carryOut": gates["cout"],
                "gates": gates,
            }
        )
        carry = gates["cout"]

    result = 0
    for s in stages:
        result |= s["sum"] << s["bit"]

    carry_out = carry
    is_sub_mode = operation in ("sub", "dec")
    borrow = (1 if carry_out == 0 else 0) if is_sub_mode else 0
    flag = borrow if is_sub_mode else carry_out

    if operation == "add":
        steps = [
            f"Selector 00 (A + B): Operand MUX passes B = {b:04b}, Cin MUX = 0.",
            f"4-bit Adder computes {a:04b} + {y_bus:04b} + 0 = {result:04b} ({result}).",
            f"Carry / overflow = {'yes (Cout = 1)' if flag else 'no (Cout = 0)'}.",
        ]
    elif operation == "sub":
        steps = [
            f"Selector 01 (A − B = A + NOT(B) + 1): Operand MUX passes ~B = {y_bus:04b}, Cin MUX = 1.",
            f"4-bit Adder computes {a:04b} + {y_bus:04b} + 1 = {result:04b} (Cout = {carry_out}).",
            f"Result = {result:04b} ({result}). Borrow / underflow = {'yes (A < B, Cout = 0)' if flag else 'no (A ≥ B, Cout = 1)'}.",
        ]
    elif operation == "inc":
        steps = [
            f"Selector 10 (A + 1): Operand MUX passes 0000, Cin MUX = 1.",
            f"4-bit Adder computes {a:04b} + 0000 + 1 = {result:04b} ({result}).",
            f"Carry / overflow = {'yes (Cout = 1)' if flag else 'no (Cout = 0)'}.",
        ]
    else:
        steps = [
            f"Selector 11 (A − 1): Operand MUX passes 1111 (two's comp -1), Cin MUX = 0.",
            f"4-bit Adder computes {a:04b} + 1111 + 0 = {result:04b} (Cout = {carry_out}).",
            f"Result = {result:04b} ({result}). Borrow / underflow = {'yes (A < 1, Cout = 0)' if flag else 'no (A ≥ 1, Cout = 1)'}.",
        ]

    return {
        "inputs": {"a": a, "b": b, "operation": operation},
        "outputs": {
            "result": result,
            "flag": flag,
            "flagLabel": flag_label,
            "carryOut": carry_out,
            "borrow": borrow,
        },
        "modeCode": mode_code,
        "operandMux": {
            "yBus": y_bus,
            "cin": cin,
            "s1": int(mode_code[0]),
            "s0": int(mode_code[1]),
        },
        "stages": stages,
        "steps": steps,
    }


def truth_table_arithmetic_unit() -> list[dict]:
    rows = []
    for a in range(16):
        for b in range(16):
            for operation in ("add", "sub", "inc", "dec"):
                inp = {"a": a, "b": b, "operation": operation}
                rows.append({"input": inp, "output": simulate_arithmetic_unit(inp)["outputs"]})
    return rows
