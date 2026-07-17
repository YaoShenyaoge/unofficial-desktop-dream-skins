# Security policy

## Supported versions

Security fixes are applied to the latest commit on the default branch.

## Reporting a vulnerability

Please use GitHub's private vulnerability-reporting feature for this repository when it is enabled. Do not include tokens, cookies, personal data, or a reachable debugging endpoint in a public issue.

Reports involving local CDP exposure should state the affected script and minimal reproducible steps. The maintainers will acknowledge reports and coordinate a fix before public disclosure.

## Scope

This repository deliberately interacts only with local loopback CDP endpoints. Reports about exposing that endpoint to a network, bypassing the endpoint validation, or modifying signed application files are in scope.
