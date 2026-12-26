# Soul Capability Ownership

Canonical ownership registry for the six independent Soul nuclei.

| Family | Owner | Fallback | Primary consumers |
|---|---|---|---|
| `android.*` | N01 | N06 | N02,N03,N05,N06 |
| `conversation.*` | N05 | — | N01,N02,N03,N04,N06,N07 |
| `perception.*` | N03 | N01 | N01,N02,N04,N05,N06 |
| `document.*` | N04 | N06 | N01,N02,N03,N05,N06 |
| `inference.*` | N05 | N02 (exact advertised capabilities only) | N01,N02,N03,N04,N06,N07 |
| `cognitive.*` | N06 | N05,N02 | N01,N02,N03,N04,N05 |
| `mesh.*` | N01 | N06 | N02,N03,N04,N05,N06 |

## Execution rule

`owner` is authoritative for remote execution. A nucleus may retain a local handler as an optimization/fallback, but local declaration does not change ownership. The router must distinguish `declared`, `executable`, `owner`, `consumer`, and `fallback`.

## Compatibility

This document is additive. Existing handlers, transports and legacy names remain valid until explicitly migrated.

## Authority reconciliation — 2026-12-26

Earlier copies listed N02 as the primary owner of `conversation.*`. That assignment is superseded: N05 is the authoritative inference/conversation nucleus. N02 remains a fallback only for the exact `inference.reason` capability it advertises; it is not a verified fallback for `conversation.*`. A peer advertisement does not override the canonical owner.