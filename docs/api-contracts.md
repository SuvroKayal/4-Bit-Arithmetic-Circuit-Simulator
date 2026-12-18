# LUMEN API Contracts

Base URL (local): `http://127.0.0.1:8000/api` (proxied via `/api` in Vite dev server).

## `GET /api/health`
Returns backend health status.
```json
{
  "status": "ok",
  "service": "lumen-backend",
  "mode": "demo",
  "persistence": "in-memory"
}
```

## `GET /api/circuits`
Returns an array of `CircuitMetadata` objects for all six circuits.

## `GET /api/circuits/{circuit_id}`
Returns `CircuitMetadata` for the requested circuit, or `404` if not found.

## `POST /api/circuits/{circuit_id}/simulate`
**Request:**
```json
{
  "inputs": { "a": 9, "b": 6, "cin": 0 }
}
```
**Response (`200`):**
```json
{
  "circuitId": "adder-4bit",
  "inputs": { "a": 9, "b": 6, "cin": 0 },
  "outputs": { "sum": 15, "cout": 0 },
  "stages": [...],
  "steps": [...]
}
```
**Errors:** `404` (unknown circuit), `422` (invalid/missing inputs).

## `GET /api/circuits/{circuit_id}/truth-table`
Returns `{ "circuitId": "...", "count": N, "rows": [...] }`.

## `POST /api/feedback`
**Request:**
```json
{
  "category": "Learning Experience",
  "subject": "Clear carry path",
  "message": "The 4-bit adder stages make carry propagation obvious."
}
```
**Response (`201`):**
```json
{
  "id": "uuid",
  "status": "accepted",
  "persisted": false,
  "notice": "Demo feedback accepted in memory only. Persistence is not guaranteed across server restarts.",
  "category": "Learning Experience",
  "subject": "Clear carry path"
}
```
