def _bit(value: int) -> int:
    return 1 if value else 0


def full_adder_cell(a: int, b: int, cin: int) -> dict:
    a_b = _bit(a)
    b_b = _bit(b)
    cin_b = _bit(cin)
    xor1 = a_b ^ b_b
    sum_bit = xor1 ^ cin_b
    and1 = a_b & b_b
    and2 = xor1 & cin_b
    cout_bit = and1 | and2
    return {"sum": sum_bit, "cout": cout_bit}


def full_adder_gates(a: int, b: int, cin: int) -> dict:
    a_b = _bit(a)
    b_b = _bit(b)
    cin_b = _bit(cin)
    xor1 = a_b ^ b_b
    sum_bit = xor1 ^ cin_b
    and1 = a_b & b_b
    and2 = xor1 & cin_b
    cout_bit = and1 | and2
    return {
        "xor1": xor1,
        "and1": and1,
        "and2": and2,
        "sum": sum_bit,
        "cout": cout_bit,
    }


def simulate_full_adder(inputs: dict) -> dict:
    a = _bit(inputs["a"])
    b = _bit(inputs["b"])
    cin = _bit(inputs["cin"])
    gates = full_adder_gates(a, b, cin)
    result = {"sum": gates["sum"], "cout": gates["cout"]}
    return {
        "inputs": {"a": a, "b": b, "cin": cin},
        "outputs": result,
        "gates": gates,
        "steps": [
            f"XOR1: A ⊕ B = {a} ⊕ {b} = {gates['xor1']}",
            f"XOR2 (Sum): (A ⊕ B) ⊕ Cin = {gates['xor1']} ⊕ {cin} = {result['sum']}",
            f"AND1 (A·B) = {gates['and1']}, AND2 ((A⊕B)·Cin) = {gates['and2']}",
            f"OR (Cout): {gates['and1']} + {gates['and2']} = {result['cout']}.",
        ],
    }


def truth_table_full_adder() -> list[dict]:
    rows = []
    for a in (0, 1):
        for b in (0, 1):
            for cin in (0, 1):
                inp = {"a": a, "b": b, "cin": cin}
                rows.append({"input": inp, "output": simulate_full_adder(inp)["outputs"]})
    return rows
