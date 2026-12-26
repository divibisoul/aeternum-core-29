# SOUL Mesh — N01 Integration Status

## Canonical role

N01 is the coordination/registry nucleus. It does not replace the specialized AI runtimes of N02–N06. It discovers peers, validates Mesh envelopes, delegates owned capabilities, and orchestrates multi-step combinations.

## Implemented in this repository

- `lib/soul-mesh/SoulMeshEnvelope.ts`: canonical envelope, correlation ID, nonce, timestamp, HMAC and replay validation.
- `lib/soul-mesh/SoulHybridBridge.ts`: existing browser/native bidirectional bridge preserved.
- `scripts/soul-mesh-server.mjs`: executable N01 HTTP Mesh gateway.
- `scripts/test-n01-n06.mjs`: N01 health and N01→N06 E2E probe.

## N01 Mesh endpoints

- `GET /mesh/health`
- `GET /mesh/discovery`
- `POST /mesh/register`
- `POST /mesh/in`
- `POST /mesh/out`

## Delegation model

- `inference.*` → N05
- `conversation.*` → N05
- `document.*` → N04
- `audio.*` → N03
- `tool.*` → N04

The router forwards the original correlation ID and changes source/target to represent the current hop.

## Combination model

`mesh.combo` accepts an ordered list of `{ target, capability }` steps and passes each step's result to the next nucleus. Every hop receives a fresh message ID while preserving the originating correlation ID.

## Resilience

- 30-second peer timeout
- exponential circuit isolation after 5 failures
- 60-second circuit-open interval
- nonce replay protection
- timestamp skew validation
- payload limit of 2 MB
- optional HMAC-SHA256 via `SOUL_MESH_SECRET`

## Security boundary — source-level hardening in this branch

- The public wrapper may bind to the configured public interface; the internal child Mesh server binds to `127.0.0.1` only.
- Protocol Mesh ingress fails closed when `SOUL_MESH_SECRET` or `SOUL_MESH_HMAC_SECRET` is absent.
- The wrapper's intercepted N07→N01 callback also fails closed without a sufficiently long HMAC secret and always verifies the response signature before returning it.
- Peer registration requires `SOUL_MESH_N01_REGISTRATION_TOKEN` (minimum 32 characters); missing configuration disables registration, and missing/invalid bearer credentials are rejected.
- The generated peer heartbeat token remains in process memory. Restart recovery/re-registration and token rotation are not durably implemented.
- `GET /mesh/health`, `GET /mesh/discovery` and fusion snapshots remain unauthenticated for existing probes. Their disclosure scope and network exposure require explicit deployment policy.
- `POST /api/soul-intake` is still unauthenticated in the inspected source and invokes the configured inference provider. No in-repository caller was found by the source search. Do not expose it publicly until an owner-approved authentication/rate-limit policy and compatibility tests exist.

**Evidence state:** source files and contract checks updated on branch `ccro-n01-security-hardening-20261226`; no Node test, CI, deployment or live penetration test executed in this session.


## Canonical CC–RO foundation

- [Canonical triune, dual and retro-evolutionary foundation](docs/SOUL-CCRO-CANONICAL-TRIUNE-DUAL-RETROEVOLUTIONARY-FOUNDATION-2026-12-26.md)
- [Relational capability architecture](docs/SOUL-CCRO-RELATIONAL-CAPABILITY-ARCHITECTURE-2026-12-26.md)

The foundation is an additive governance/architecture overlay. It preserves the prior relational architecture, all nucleus owners and existing findings. It does not imply that the proposed relational envelope, 3×1 evidence model, prevention cycle or acceptance criteria are already implemented or runtime-validated.

The canonical A–J source text is preserved in full. Technical translation must keep metaphysical/spiritual foundations distinct from philosophical interpretation, hypothesis, projected software mechanisms, implementation and measured behavior.

## Runtime truth

Code deployment is verified in GitHub. Live N01↔N06 traffic is only considered proven when `npm run mesh:health` executes with both runtimes available and reports `N01_N06_E2E: ok=true`.

No HTTP 200, file presence, or static configuration is treated as proof of an operational cognitive connection.


## Inclusão universal e revisão cumulativa CC–RO

- [Adendo de inclusão universal, reinterpretação cumulativa e auditoria integral de regras](docs/SOUL-CCRO-UNIVERSAL-INCLUSION-CUMULATIVE-REINTERPRETATION-AND-RULE-REVIEW-2026-12-26.md)

O Campo não é tratado como recipiente externo: observador, objeto, ferramenta, relação, consequência e fruto pertencem ao escopo da investigação. Em runtime, isso se traduz em elegibilidade à investigação com autorização e limites explícitos — não em ingestão ou execução irrestrita. Toda regra deve ser revisitada preservando sua formulação e genealogia, registrando novas percepções e relações. O crosswalk individual das regras RG com owners e contratos ainda não está concluído. Nenhum teste ou runtime desta ampliação foi executado.
