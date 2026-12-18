from app.circuits.full_subtractor import full_subtractor_gates


def simulate_subtractor_4bit(inputs: dict) -> dict:
    a = int(inputs["a"]) & 15
    b = int(inputs["b"]) & 15

    borrow = 0
    stages = []
    for i in range(4):
        a_bit = (a >> i) & 1
        b_bit = (b >> i) & 1
        gates = full_subtractor_gates(a_bit, b_bit, borrow)
        stages.append(
            {
                "bit": i,
                "a": a_bit,
                "b": b_bit,
                "borrowIn": borrow,
                "difference": gates["difference"],
                "borrowOut": gates["bout"],
                "gates": gates,
            }
        )
        borrow = gates["bout"]

    difference = 0
    for stage in stages:
        difference |= stage["difference"] << stage["bit"]

    steps = [
        f"{a:04b} − {b:04b}",
        *[
            f"Stage {s['bit']}: {s['a']} − {s['b']} − borrow {s['borrowIn']} → difference {s['difference']}, borrow {s['borrowOut']}"
            for s in stages
        ],
        f"Borrow / underflow = {'yes' if borrow else 'no'}.",
        f"The 4-bit two's-complement representation is {difference:04b}.",
    ]
    return {
        "inputs": {"a": a, "b": b},
        "outputs": {
            "difference": difference,
            "borrow": borrow,
            "underflow": bool(borrow),
            "twosComplement": difference,
        },
        "stages": stages,
        "steps": steps,
    }


def truth_table_subtractor_4bit() -> list[dict]:
    rows = []
    for a in range(16):
        for b in range(16):
            inp = {"a": a, "b": b}
            rows.append({"input": inp, "output": simulate_subtractor_4bit(inp)["outputs"]})
    return rows
