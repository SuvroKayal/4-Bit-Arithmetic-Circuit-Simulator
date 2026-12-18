import sys
from pathlib import Path

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.circuits.operation_mapping import build_operation_map  # noqa: E402
from app.circuits.registry import SIMULATORS  # noqa: E402
from app.main import app  # noqa: E402

client = TestClient(app)


def _assert_valid_dag_and_order(ops: list[dict]):
    assert len(ops) > 0
    seen = set()
    for expected_idx, op in enumerate(ops):
        assert op["stepIndex"] == expected_idx
        assert op["operationId"] not in seen
        assert op["svgElementId"]
        assert len(op["wireIds"]) > 0
        for dep in op["dependsOn"]:
            assert dep in seen, f"Dependency {dep} must appear before {op['operationId']}"
        seen.add(op["operationId"])


def test_mux_operation_mapping_all_64_combinations():
    for d0 in (0, 1):
        for d1 in (0, 1):
            for d2 in (0, 1):
                for d3 in (0, 1):
                    for s0 in (0, 1):
                        for s1 in (0, 1):
                            inp = {"d0": d0, "d1": d1, "d2": d2, "d3": d3, "s0": s0, "s1": s1}
                            sim = SIMULATORS["mux-4to1"](inp)
                            ops = build_operation_map("mux-4to1", sim)
                            _assert_valid_dag_and_order(ops)
                            assert len(ops) == 1
                            assert ops[0]["output"]["y"] == sim["outputs"]["y"]
                            assert ops[0]["svgElementId"] == "mux-4to1-core"
                            assert f"wire-d{sim['selected']}" in ops[0]["wireIds"]


def test_full_adder_operation_mapping_all_8_combinations():
    for a in (0, 1):
        for b in (0, 1):
            for cin in (0, 1):
                inp = {"a": a, "b": b, "cin": cin}
                sim = SIMULATORS["full-adder"](inp)
                ops = build_operation_map("full-adder", sim)
                _assert_valid_dag_and_order(ops)
                by_id = {op["operationId"]: op for op in ops}
                assert by_id["fa-xor2"]["output"]["sum"] == sim["outputs"]["sum"]
                assert by_id["fa-or1"]["output"]["cout"] == sim["outputs"]["cout"]
                assert [op["svgElementId"] for op in ops] == [
                    "fa-xor1",
                    "fa-and1",
                    "fa-xor2",
                    "fa-and2",
                    "fa-or1",
                ]


def test_adder_4bit_operation_mapping_all_512_combinations():
    for cin in (0, 1):
        for a in range(16):
            for b in range(16):
                inp = {"a": a, "b": b, "cin": cin}
                sim = SIMULATORS["adder-4bit"](inp)
                ops = build_operation_map("adder-4bit", sim)
                _assert_valid_dag_and_order(ops)
                assert len(ops) == 8
                by_id = {op["operationId"]: op for op in ops}
                sum_val = sum(by_id[f"fa{i}-sum"]["output"]["sum"] << i for i in range(4))
                assert sum_val == sim["outputs"]["sum"]
                assert by_id["fa3-cout"]["output"]["carryOut"] == sim["outputs"]["cout"]


def test_full_subtractor_operation_mapping_all_8_combinations():
    for a in (0, 1):
        for b in (0, 1):
            for bin_val in (0, 1):
                inp = {"a": a, "b": b, "bin": bin_val}
                sim = SIMULATORS["full-subtractor"](inp)
                ops = build_operation_map("full-subtractor", sim)
                _assert_valid_dag_and_order(ops)
                by_id = {op["operationId"]: op for op in ops}
                assert by_id["fs-xor2"]["output"]["difference"] == sim["outputs"]["difference"]
                assert by_id["fs-or1"]["output"]["bout"] == sim["outputs"]["bout"]


def test_subtractor_4bit_operation_mapping_all_256_combinations():
    for a in range(16):
        for b in range(16):
            inp = {"a": a, "b": b}
            sim = SIMULATORS["subtractor-4bit"](inp)
            ops = build_operation_map("subtractor-4bit", sim)
            _assert_valid_dag_and_order(ops)
            assert len(ops) == 8
            by_id = {op["operationId"]: op for op in ops}
            diff_val = sum(by_id[f"fs{i}-diff"]["output"]["difference"] << i for i in range(4))
            assert diff_val == sim["outputs"]["difference"]
            assert by_id["fs3-bout"]["output"]["borrowOut"] == sim["outputs"]["borrow"]


def test_arithmetic_unit_operation_mapping_all_modes():
    for operation in ("add", "sub", "inc", "dec"):
        for a in range(16):
            for b in (0, 3, 8, 15):
                inp = {"a": a, "b": b, "operation": operation}
                sim = SIMULATORS["arithmetic-unit"](inp)
                ops = build_operation_map("arithmetic-unit", sim)
                _assert_valid_dag_and_order(ops)
                assert len(ops) == 10
                by_id = {op["operationId"]: op for op in ops}
                assert by_id["alu-mux-b"]["output"]["yBus"] == sim["operandMux"]["yBus"]
                assert by_id["alu-mux-cin"]["output"]["cin"] == sim["operandMux"]["cin"]
                res_val = sum(by_id[f"alu-fa{i}-sum"]["output"]["sum"] << i for i in range(4))
                assert res_val == sim["outputs"]["result"]
                assert by_id["alu-fa3-cout"]["output"]["carryOut"] == sim["outputs"]["carryOut"]


def test_api_simulate_returns_deterministic_operation_map():
    res1 = client.post("/api/circuits/full-adder/simulate", json={"inputs": {"a": 1, "b": 1, "cin": 0}})
    res2 = client.post("/api/circuits/full-adder/simulate", json={"inputs": {"a": 1, "b": 1, "cin": 0}})
    assert res1.status_code == 200
    assert res1.json()["operationMap"] == res2.json()["operationMap"]
    assert len(res1.json()["operationMap"]) == 5
