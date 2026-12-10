# Verifying a release

The release workflow publishes images to `ghcr.io/nerveyyyy/ormod-rcon`. It signs each image with a keyless cosign signature and attaches two GitHub attestations: build provenance and an SPDX SBOM.

`compose.yaml` pins the dashboard version in its `api` image. Verify that tag before `docker compose up`, and again after each `git pull` that changes it. The commands below use `0.1.0`. Swap it for the version in `compose.yaml`.

## Image signature

The workflow signs with cosign 3, so verify with cosign 3 or newer.

```sh
cosign verify ghcr.io/nerveyyyy/ormod-rcon:0.1.0 \
  --certificate-identity https://github.com/Nerveyyyy/ormod-rcon/.github/workflows/release.yml@refs/tags/v0.1.0 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

A pass means `release.yml` in this repo signed the image while running for the `v0.1.0` tag.

## Provenance and SBOM

```sh
gh attestation verify oci://ghcr.io/nerveyyyy/ormod-rcon:0.1.0 \
  --repo Nerveyyyy/ormod-rcon \
  --signer-workflow Nerveyyyy/ormod-rcon/.github/workflows/release.yml \
  --source-ref refs/tags/v0.1.0

gh attestation verify oci://ghcr.io/nerveyyyy/ormod-rcon:0.1.0 \
  --repo Nerveyyyy/ormod-rcon \
  --predicate-type https://spdx.dev/Document/v2.3
```

## The ormod-rcon npm package

Releases go to npm through trusted publishing, with provenance. In a project that depends on it:

```sh
npm audit signatures
```
