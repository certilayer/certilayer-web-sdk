# Changelog

## 1.5.1 — 2026-11-27

### Added
- Console banner: prints the CertiLayer logo and a docs link once per page load, in the browser only (never in SSR or Node). Disable it with `banner: false` in `init()`.

## 1.5.0 — 2026-11-21

### Added
- `setUserId(id)`: attach an opaque end-user id to every batch (`user_id`). Use the same id with `eraseUser` / `erase_user` in the Node and Python SDKs.
- `device_class` hint (`desktop` / `mobile` / `tablet` / `unknown`) sent with each batch; validated by the gateway.
- Delivery retry policy.

### Changed
- Badge redesign.

### Fixed
- History patch fix.
- `stop()` clears the user id after the final flush.

## 1.4.0
- Previous release.
