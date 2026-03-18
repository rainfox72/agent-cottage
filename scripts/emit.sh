#!/bin/bash
# Quick event emitter for Agent Cottage live sessions
# Usage: ./scripts/emit.sh '{"type":"agent.status_changed","payload":{"id":"claude","status":"typing","displayActivity":"Writing code..."}}'
curl -s -X POST http://localhost:3001/ingest/manual \
  -H 'Content-Type: application/json' \
  -d "$1" 2>/dev/null
