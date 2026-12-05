# Security Policy

Security fixes go into the latest published version.

## Reporting a vulnerability

Please report it privately through GitHub's [Report a vulnerability](https://github.com/pxseu/next-export-routes/security/advisories/new) form instead of a public issue. If that doesn't work for you, reach out via [GitHub](https://github.com/pxseu) and ask for a private contact first, without any details.

Useful things to include: the version, the `next.config` that triggers it, and what got written to `_headers`/`_redirects` vs what you expected. A security header that quietly goes missing or lands on the wrong paths counts.

## Scope

This covers the next-export-routes package and this repo. How a host interprets `_headers` and `_redirects` is up to the host, so report that to them.
