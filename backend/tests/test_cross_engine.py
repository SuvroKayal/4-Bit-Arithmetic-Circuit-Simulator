import json
import shutil
import subprocess
from pathlib import Path

import pytest

from app.circuits.adder_4bit import simulate_adder_4bit
from app.circuits.arithmetic_unit import simulate_arithmetic_unit, truth_table_arithmetic_unit
from app.circuits.full_adder import simulate_full_adder
from app.circuits.full_subtractor import simulate_full_subtractor
from app.circuits.multiplexer import simulate_mux
from app.circuits.subtractor_4bit import simulate_subtractor_4bit

ROOT_DIR = Path(__file__).resolve().parents[2]
JS_ENGINE_URL = (ROOT_DIR / "src" / "circuitEngine.js").as_uri()


def _run_node_eval(cases: list[dict]) -> dict:
    node_bin = shutil.which("node")
    if not node_bin:
        pytest.skip("Node.js is required for JS/Python cross-engine verification.")

    script = (
        f"import {{ engineMap, truthTableFor }} from {json.dumps(JS_ENGINE_URL)};\n"
        f"const cases = {json.dumps(cases)};\n"
        "const simResults = cases.map((c) => ({\n"
        "  circuitId: c.circuitId,\n"
        "  inputs: c.inputs,\n"
        "  result: engineMap[c.circuitId](c.inputs),\n"
        "}));\n"
        "const ttCounts = {\n"
        "  'mux-4to1': truthTableFor('mux-4to1').length,\n"
        "  'full-adder': truthTableFor('full-adder').length,\n"
        "  'adder-4bit': truthTableFor('adder-4bit').length,\n"
        "  'full-subtractor': truthTableFor('full-subtractor').length,\n"
        "  'subtractor-4bit': truthTableFor('subtractor-4bit').length,\n"
        "  'arithmetic-unit': truthTableFor('arithmetic-unit').length,\n"
        "};\n"
        "console.log(JSON.stringify({ simResults, ttCounts }));\n"
    )
    proc = subprocess.run(
        [node_bin, "--input-type=module", "-e", script],
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def test_python_and_js_engines_match_across_all_circuits_and_boundaries():
    py_engines = {
        "mux-4to1": simulate_mux,
        "full-adder": simulate_full_adder,
        "adder-4bit": simulate_adder_4bit,
        "full-subtractor": simulate_full_subtractor,
        "subtractor-4bit": simulate_subtractor_4bit,
        "arithmetic-unit": simulate_arithmetic_unit,
    }

    cases = [
        {"circuitId": "mux-4to1", "inputs": {"d0": 0, "d1": 0, "d2": 0, "d3": 0, "s0": 0, "s1": 0}},
        {"circuitId": "mux-4to1", "inputs": {"d0": 1, "d1": 0, "d2": 1, "d3": 0, "s0": 1, "s1": 1}},
        {"circuitId": "mux-4to1", "inputs": {"d0": 0, "d1": 1, "d2": 0, "d3": 1, "s0": 1, "s1": 0}},
        {"circuitId": "full-adder", "inputs": {"a": 0, "b": 0, "cin": 0}},
        {"circuitId": "full-adder", "inputs": {"a": 1, "b": 1, "cin": 1}},
        {"circuitId": "full-adder", "inputs": {"a": 1, "b": 0, "cin": 1}},
        {"circuitId": "adder-4bit", "inputs": {"a": 0, "b": 0, "cin": 0}},
        {"circuitId": "adder-4bit", "inputs": {"a": 15, "b": 15, "cin": 1}},
        {"circuitId": "adder-4bit", "inputs": {"a": 9, "b": 6, "cin": 1}},
        {"circuitId": "full-subtractor", "inputs": {"a": 0, "b": 0, "bin": 0}},
        {"circuitId": "full-subtractor", "inputs": {"a": 0, "b": 1, "bin": 1}},
        {"circuitId": "full-subtractor", "inputs": {"a": 1, "b": 1, "bin": 0}},
        {"circuitId": "subtractor-4bit", "inputs": {"a": 0, "b": 0}},
        {"circuitId": "subtractor-4bit", "inputs": {"a": 0, "b": 1}},
        {"circuitId": "subtractor-4bit", "inputs": {"a": 3, "b": 8}},
        {"circuitId": "subtractor-4bit", "inputs": {"a": 15, "b": 15}},
        {"circuitId": "arithmetic-unit", "inputs": {"a": 0, "b": 0, "operation": "add"}},
        {"circuitId": "arithmetic-unit", "inputs": {"a": 15, "b": 15, "operation": "add"}},
        {"circuitId": "arithmetic-unit", "inputs": {"a": 3, "b": 8, "operation": "sub"}},
        {"circuitId": "arithmetic-unit", "inputs": {"a": 0, "b": 15, "operation": "sub"}},
        {"circuitId": "arithmetic-unit", "inputs": {"a": 15, "b": 7, "operation": "inc"}},
        {"circuitId": "arithmetic-unit", "inputs": {"a": 0, "b": 7, "operation": "dec"}},
    ]

    payload = _run_node_eval(cases)

    assert payload["ttCounts"] == {
        "mux-4to1": 64,
        "full-adder": 8,
        "adder-4bit": 512,
        "full-subtractor": 8,
        "subtractor-4bit": 256,
        "arithmetic-unit": len(truth_table_arithmetic_unit()),
    }

    for item in payload["simResults"]:
        cid = item["circuitId"]
        js_res = item["result"]
        py_res = py_engines[cid](item["inputs"])
        assert py_res["outputs"] == js_res["outputs"], f"Output mismatch for {cid} {item['inputs']}"
        if "stages" in py_res:
            assert py_res["stages"] == js_res["stages"], f"Stage mismatch for {cid} {item['inputs']}"
