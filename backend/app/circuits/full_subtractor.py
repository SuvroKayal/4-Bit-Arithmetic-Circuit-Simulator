def _bit(value: int) -> int:
    return 1 if value else 0


def full_subtractor_cell(a: int, b: int, bin_val: int) -> dict:
    a_b = _bit(a)
    b_b = _bit(b)
    bin_b = _bit(bin_val)
    difference = a_b ^ b_b ^ bin_b
    bout = 1 if (((1 - a_b) & b_b) | ((1 - a_b) & bin_b) | (b_b & bin_b)) else 0
    return {"difference": difference, "bout": bout}


def full_subtractor_gates(a: int, b: int, bin_val: int) -> dict:
    a_b = _bit(a)
    b_b = _bit(b)
    bin_b = _bit(bin_val)
    xor1 = a_b ^ b_b
    difference = xor1 ^ bin_b
    not_a = 1 - a_b
    not_xor1 = 1 - xor1
    and1 = not_a & b_b
    and2 = not_xor1 & bin_b
    bout = and1 | and2
    return {
        "xor1": xor1,
        "notA": not_a,
        "notXor1": not_xor1,
        "and1": and1,
        "and2": and2,
        "difference": difference,
        "bout": bout,
    }


def simulate_full_subtractor(inputs: dict) -> dict:
    a = _bit(inputs["a"])
    b = _bit(inputs["b"])
    bin_val = _bit(inputs["bin"])
    gates = full_subtractor_gates(a, b, bin_val)
    result = {"difference": gates["difference"], "bout": gates["bout"]}
    return {
        "inputs": {"a": a, "b": b, "bin": bin_val},
        "outputs": result,
        "gates": gates,
        "steps": [
            f"XOR1: A ⊕ B = {a} ⊕ {b} = {gates['xor1']}",
            f"XOR2 (Diff): (A ⊕ B) ⊕ Bin = {gates['xor1']} ⊕ {bin_val} = {result['difference']}",
            f"AND1 (~A·B) = {gates['and1']}, AND2 (~(A⊕B)·Bin) = {gates['and2']}",
            f"OR (Bout): {gates['and1']} + {gates['and2']} = {result['bout']}.",
        ],
    }


def truth_table_full_subtractor() -> list[dict]:
    rows = []
    for a in (0, 1):
        for b in (0, 1):
            for bin_val in (0, 1):
                inp = {"a": a, "b": b, "bin": bin_val}
                rows.append({"input": inp, "output": simulate_full_subtractor(inp)["outputs"]})
    return rows
