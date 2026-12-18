from typing import Any


def _op(
    step_index: int,
    operation_id: str,
    gate_type: str,
    svg_element_id: str,
    wire_ids: list[str],
    inputs: dict[str, Any],
    output: dict[str, Any],
    depends_on: list[str],
    expression: str,
    stage: str | None = None,
) -> dict[str, Any]:
    return {
        "stepIndex": step_index,
        "operationId": operation_id,
        "stage": stage,
        "gateType": gate_type,
        "svgElementId": svg_element_id,
        "wireIds": wire_ids,
        "inputs": inputs,
        "output": output,
        "dependsOn": depends_on,
        "expression": expression,
    }


def map_mux_operations(sim: dict[str, Any]) -> list[dict[str, Any]]:
    inp = sim["inputs"]
    out = sim["outputs"]
    selected = sim["selected"]
    return [
        _op(
            step_index=0,
            operation_id="mux-select",
            stage="core",
            gate_type="MUX",
            svg_element_id="mux-4to1-core",
            wire_ids=["wire-s1", "wire-s0", f"wire-d{selected}", "wire-y"],
            inputs={
                "s1": inp["s1"],
                "s0": inp["s0"],
                f"d{selected}": inp[f"d{selected}"],
            },
            output={"y": out["y"], "selected": selected},
            depends_on=[],
            expression=f"S1S0={inp['s1']}{inp['s0']} → Y = D{selected} = {out['y']}",
        )
    ]


def map_full_adder_operations(sim: dict[str, Any]) -> list[dict[str, Any]]:
    inp = sim["inputs"]
    g = sim["gates"]
    return [
        _op(
            step_index=0,
            operation_id="fa-xor1",
            stage="core",
            gate_type="XOR",
            svg_element_id="fa-xor1",
            wire_ids=["wire-a-xor1", "wire-b-xor1", "wire-xor1-xor2", "wire-xor1-and2"],
            inputs={"a": inp["a"], "b": inp["b"]},
            output={"xor1": g["xor1"]},
            depends_on=[],
            expression=f"A ⊕ B = {inp['a']} ⊕ {inp['b']} = {g['xor1']}",
        ),
        _op(
            step_index=1,
            operation_id="fa-and1",
            stage="core",
            gate_type="AND",
            svg_element_id="fa-and1",
            wire_ids=["wire-a-and1", "wire-b-and1", "wire-and1-or1"],
            inputs={"a": inp["a"], "b": inp["b"]},
            output={"and1": g["and1"]},
            depends_on=[],
            expression=f"A · B = {inp['a']} · {inp['b']} = {g['and1']}",
        ),
        _op(
            step_index=2,
            operation_id="fa-xor2",
            stage="core",
            gate_type="XOR",
            svg_element_id="fa-xor2",
            wire_ids=["wire-xor1-xor2", "wire-cin-xor2", "wire-sum"],
            inputs={"xor1": g["xor1"], "cin": inp["cin"]},
            output={"sum": g["sum"]},
            depends_on=["fa-xor1"],
            expression=f"(A ⊕ B) ⊕ Cin = {g['xor1']} ⊕ {inp['cin']} = {g['sum']}",
        ),
        _op(
            step_index=3,
            operation_id="fa-and2",
            stage="core",
            gate_type="AND",
            svg_element_id="fa-and2",
            wire_ids=["wire-xor1-and2", "wire-cin-and2", "wire-and2-or1"],
            inputs={"xor1": g["xor1"], "cin": inp["cin"]},
            output={"and2": g["and2"]},
            depends_on=["fa-xor1"],
            expression=f"(A ⊕ B) · Cin = {g['xor1']} · {inp['cin']} = {g['and2']}",
        ),
        _op(
            step_index=4,
            operation_id="fa-or1",
            stage="core",
            gate_type="OR",
            svg_element_id="fa-or1",
            wire_ids=["wire-and1-or1", "wire-and2-or1", "wire-cout"],
            inputs={"and1": g["and1"], "and2": g["and2"]},
            output={"cout": g["cout"]},
            depends_on=["fa-and1", "fa-and2"],
            expression=f"AND1 + AND2 = {g['and1']} + {g['and2']} = {g['cout']}",
        ),
    ]


def map_adder_4bit_operations(sim: dict[str, Any]) -> list[dict[str, Any]]:
    ops: list[dict[str, Any]] = []
    idx = 0
    for s in sim["stages"]:
        bit = s["bit"]
        g = s["gates"]
        prev_carry_op = f"fa{bit - 1}-cout" if bit > 0 else None
        cin_deps = [prev_carry_op] if prev_carry_op else []
        cin_wire = "wire-cin" if bit == 0 else f"wire-carry-{bit - 1}"

        ops.append(
            _op(
                step_index=idx,
                operation_id=f"fa{bit}-sum",
                stage=f"stage-{bit}",
                gate_type="FA",
                svg_element_id=f"adder4-fa-{bit}",
                wire_ids=[f"wire-a-{bit}", f"wire-b-{bit}", cin_wire, f"wire-sum-{bit}"],
                inputs={"a": s["a"], "b": s["b"], "carryIn": s["carryIn"], "xor1": g["xor1"]},
                output={"sum": s["sum"]},
                depends_on=cin_deps,
                expression=f"Stage {bit}: {s['a']} ⊕ {s['b']} ⊕ {s['carryIn']} = {s['sum']}",
            )
        )
        idx += 1
        ops.append(
            _op(
                step_index=idx,
                operation_id=f"fa{bit}-cout",
                stage=f"stage-{bit}",
                gate_type="FA",
                svg_element_id=f"adder4-fa-{bit}",
                wire_ids=[f"wire-a-{bit}", f"wire-b-{bit}", cin_wire, f"wire-carry-{bit}"],
                inputs={
                    "a": s["a"],
                    "b": s["b"],
                    "carryIn": s["carryIn"],
                    "and1": g["and1"],
                    "and2": g["and2"],
                },
                output={"carryOut": s["carryOut"]},
                depends_on=cin_deps,
                expression=f"Stage {bit} Carry: ({s['a']}·{s['b']}) + ({g['xor1']}·{s['carryIn']}) = {s['carryOut']}",
            )
        )
        idx += 1
    return ops


def map_full_subtractor_operations(sim: dict[str, Any]) -> list[dict[str, Any]]:
    inp = sim["inputs"]
    g = sim["gates"]
    return [
        _op(
            step_index=0,
            operation_id="fs-xor1",
            stage="core",
            gate_type="XOR",
            svg_element_id="fs-xor1",
            wire_ids=["wire-a-xor1", "wire-b-xor1", "wire-xor1-xor2", "wire-xor1-not2"],
            inputs={"a": inp["a"], "b": inp["b"]},
            output={"xor1": g["xor1"]},
            depends_on=[],
            expression=f"A ⊕ B = {inp['a']} ⊕ {inp['b']} = {g['xor1']}",
        ),
        _op(
            step_index=1,
            operation_id="fs-not1",
            stage="core",
            gate_type="NOT",
            svg_element_id="fs-not1",
            wire_ids=["wire-a-not1", "wire-not1-and1"],
            inputs={"a": inp["a"]},
            output={"notA": g["notA"]},
            depends_on=[],
            expression=f"~A = ~{inp['a']} = {g['notA']}",
        ),
        _op(
            step_index=2,
            operation_id="fs-and1",
            stage="core",
            gate_type="AND",
            svg_element_id="fs-and1",
            wire_ids=["wire-not1-and1", "wire-b-and1", "wire-and1-or1"],
            inputs={"notA": g["notA"], "b": inp["b"]},
            output={"and1": g["and1"]},
            depends_on=["fs-not1"],
            expression=f"~A · B = {g['notA']} · {inp['b']} = {g['and1']}",
        ),
        _op(
            step_index=3,
            operation_id="fs-not2",
            stage="core",
            gate_type="NOT",
            svg_element_id="fs-not2",
            wire_ids=["wire-xor1-not2", "wire-not2-and2"],
            inputs={"xor1": g["xor1"]},
            output={"notXor1": g["notXor1"]},
            depends_on=["fs-xor1"],
            expression=f"~(A ⊕ B) = ~{g['xor1']} = {g['notXor1']}",
        ),
        _op(
            step_index=4,
            operation_id="fs-xor2",
            stage="core",
            gate_type="XOR",
            svg_element_id="fs-xor2",
            wire_ids=["wire-xor1-xor2", "wire-bin-xor2", "wire-diff"],
            inputs={"xor1": g["xor1"], "bin": inp["bin"]},
            output={"difference": g["difference"]},
            depends_on=["fs-xor1"],
            expression=f"(A ⊕ B) ⊕ Bin = {g['xor1']} ⊕ {inp['bin']} = {g['difference']}",
        ),
        _op(
            step_index=5,
            operation_id="fs-and2",
            stage="core",
            gate_type="AND",
            svg_element_id="fs-and2",
            wire_ids=["wire-not2-and2", "wire-bin-and2", "wire-and2-or1"],
            inputs={"notXor1": g["notXor1"], "bin": inp["bin"]},
            output={"and2": g["and2"]},
            depends_on=["fs-not2"],
            expression=f"~(A ⊕ B) · Bin = {g['notXor1']} · {inp['bin']} = {g['and2']}",
        ),
        _op(
            step_index=6,
            operation_id="fs-or1",
            stage="core",
            gate_type="OR",
            svg_element_id="fs-or1",
            wire_ids=["wire-and1-or1", "wire-and2-or1", "wire-bout"],
            inputs={"and1": g["and1"], "and2": g["and2"]},
            output={"bout": g["bout"]},
            depends_on=["fs-and1", "fs-and2"],
            expression=f"AND1 + AND2 = {g['and1']} + {g['and2']} = {g['bout']}",
        ),
    ]


def map_subtractor_4bit_operations(sim: dict[str, Any]) -> list[dict[str, Any]]:
    ops: list[dict[str, Any]] = []
    idx = 0
    for s in sim["stages"]:
        bit = s["bit"]
        g = s["gates"]
        prev_borrow_op = f"fs{bit - 1}-bout" if bit > 0 else None
        bin_deps = [prev_borrow_op] if prev_borrow_op else []
        bin_wire = "wire-bin" if bit == 0 else f"wire-borrow-{bit - 1}"

        ops.append(
            _op(
                step_index=idx,
                operation_id=f"fs{bit}-diff",
                stage=f"stage-{bit}",
                gate_type="FS",
                svg_element_id=f"sub4-fs-{bit}",
                wire_ids=[f"wire-a-{bit}", f"wire-b-{bit}", bin_wire, f"wire-diff-{bit}"],
                inputs={"a": s["a"], "b": s["b"], "borrowIn": s["borrowIn"], "xor1": g["xor1"]},
                output={"difference": s["difference"]},
                depends_on=bin_deps,
                expression=f"Stage {bit}: {s['a']} ⊕ {s['b']} ⊕ {s['borrowIn']} = {s['difference']}",
            )
        )
        idx += 1
        ops.append(
            _op(
                step_index=idx,
                operation_id=f"fs{bit}-bout",
                stage=f"stage-{bit}",
                gate_type="FS",
                svg_element_id=f"sub4-fs-{bit}",
                wire_ids=[f"wire-a-{bit}", f"wire-b-{bit}", bin_wire, f"wire-borrow-{bit}"],
                inputs={
                    "a": s["a"],
                    "b": s["b"],
                    "borrowIn": s["borrowIn"],
                    "and1": g["and1"],
                    "and2": g["and2"],
                },
                output={"borrowOut": s["borrowOut"]},
                depends_on=bin_deps,
                expression=f"Stage {bit} Borrow: (~{s['a']}·{s['b']}) + (~{g['xor1']}·{s['borrowIn']}) = {s['borrowOut']}",
            )
        )
        idx += 1
    return ops


def map_arithmetic_unit_operations(sim: dict[str, Any]) -> list[dict[str, Any]]:
    inp = sim["inputs"]
    mux = sim["operandMux"]
    mode_code = sim["modeCode"]
    ops: list[dict[str, Any]] = [
        _op(
            step_index=0,
            operation_id="alu-mux-b",
            stage="control",
            gate_type="MUX",
            svg_element_id="alu-mux-b",
            wire_ids=["wire-sel-bus", "wire-b-bus", "wire-sel-muxb", "wire-y-bus"],
            inputs={"b": inp["b"], "s1": mux["s1"], "s0": mux["s0"], "operation": inp["operation"]},
            output={"yBus": mux["yBus"]},
            depends_on=[],
            expression=f"Operand-B MUX (S1S0={mode_code}): Y[3:0] = {mux['yBus']:04b}",
        ),
        _op(
            step_index=1,
            operation_id="alu-mux-cin",
            stage="control",
            gate_type="MUX",
            svg_element_id="alu-mux-cin",
            wire_ids=["wire-sel-muxcin", "wire-cin-stage0"],
            inputs={"s1": mux["s1"], "s0": mux["s0"], "operation": inp["operation"]},
            output={"cin": mux["cin"]},
            depends_on=[],
            expression=f"Carry-In MUX (S1S0={mode_code}): Cin = {mux['cin']}",
        ),
    ]

    idx = 2
    for s in sim["stages"]:
        bit = s["bit"]
        g = s["gates"]
        sum_deps = ["alu-mux-b", "alu-mux-cin"] if bit == 0 else ["alu-mux-b", f"alu-fa{bit - 1}-cout"]
        cin_wire = "wire-cin-stage0" if bit == 0 else f"wire-alu-carry-{bit - 1}"

        ops.append(
            _op(
                step_index=idx,
                operation_id=f"alu-fa{bit}-sum",
                stage=f"stage-{bit}",
                gate_type="FA",
                svg_element_id=f"alu-fa-{bit}",
                wire_ids=[f"wire-alu-a-{bit}", f"wire-alu-y-{bit}", cin_wire, f"wire-alu-d-{bit}"],
                inputs={"a": s["a"], "y": s["y"], "carryIn": s["carryIn"], "xor1": g["xor1"]},
                output={"sum": s["sum"]},
                depends_on=sum_deps,
                expression=f"FA{bit}: {s['a']} ⊕ {s['y']} ⊕ {s['carryIn']} = {s['sum']}",
            )
        )
        idx += 1
        ops.append(
            _op(
                step_index=idx,
                operation_id=f"alu-fa{bit}-cout",
                stage=f"stage-{bit}",
                gate_type="FA",
                svg_element_id=f"alu-fa-{bit}",
                wire_ids=[f"wire-alu-a-{bit}", f"wire-alu-y-{bit}", cin_wire, f"wire-alu-carry-{bit}"],
                inputs={
                    "a": s["a"],
                    "y": s["y"],
                    "carryIn": s["carryIn"],
                    "and1": g["and1"],
                    "and2": g["and2"],
                },
                output={"carryOut": s["carryOut"]},
                depends_on=sum_deps,
                expression=f"FA{bit} Carry: ({s['a']}·{s['y']}) + ({g['xor1']}·{s['carryIn']}) = {s['carryOut']}",
            )
        )
        idx += 1
    return ops


OPERATION_MAPPERS = {
    "mux-4to1": map_mux_operations,
    "full-adder": map_full_adder_operations,
    "adder-4bit": map_adder_4bit_operations,
    "full-subtractor": map_full_subtractor_operations,
    "subtractor-4bit": map_subtractor_4bit_operations,
    "arithmetic-unit": map_arithmetic_unit_operations,
}


def build_operation_map(circuit_id: str, simulation_result: dict[str, Any]) -> list[dict[str, Any]]:
    mapper = OPERATION_MAPPERS.get(circuit_id)
    if not mapper:
        return []
    return mapper(simulation_result)
