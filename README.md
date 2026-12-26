# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/REPLACE_WITH_PROJECT_ID) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed.

## SOUL Mesh N01

This repository contains the N01 coordination layer for the seven-nucleus SOUL system (N01–N07). Existing UI and bridge code remain intact. The executable Mesh gateway is started with:

```sh
npm run mesh:n01
```

Default listener: `0.0.0.0:8080`.

### Mesh endpoints

- `GET /mesh/health`
- `GET /mesh/discovery`
- `POST /mesh/register`
- `POST /mesh/in`
- `POST /mesh/out`

Configure peer endpoints with `SOUL_MESH_N02_URL` through `SOUL_MESH_N06_URL`. Remote Mesh traffic requires `SOUL_MESH_SECRET` or `SOUL_MESH_HMAC_SECRET`; without a configured secret, Mesh requests fail closed. Peer registration requires a dedicated `SOUL_MESH_N01_REGISTRATION_TOKEN` of at least 32 characters. Never store either credential in source control. The wrapper exposes the public listener; its internal child server is loopback-bound.

N01 provides discovery, registration, delegation, retry/circuit protection and ordered `mesh.combo` workflows. Specialized capabilities remain owned by their respective nuclei; N01 orchestrates rather than replacing them.

To run the N01/N06 probe:

```sh
SOUL_MESH_N06_URL=http://<n06-host>:<port> npm run mesh:health
```

The probe only reports N01↔N06 as successful when the response identity and correlation ID are correct.

See `MESH_STATUS.md` for the acceptance criteria and current implementation boundary.

## What technologies are used for this project?

This project is built with Vite, TypeScript, React, shadcn-ui and Tailwind CSS.

## How can I deploy this project?

Open the Lovable project and publish it using the deployment controls provided there.

## Canonical transport registry — additive integration (2026-10-05)

The existing HybridTransportRegistry remains the compatibility authority for transport selection. The new `src/core/mesh/TransportRegistry.ts` is the N01 core integration facade: it preserves the legacy envelope, normalizes legacy messages when required, and creates/verifies the canonical Soul Mesh envelope (`contractVersion: 1.1.0`) for the core MeshRouter.

This is an additive compatibility boundary. No existing transport, gateway, bridge, envelope file, or application capability is removed.

Validation command:

```sh
npm run mesh:transport:unit
```
