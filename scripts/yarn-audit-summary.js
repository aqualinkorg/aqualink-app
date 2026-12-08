#!/usr/bin/env node
/* Run: `yarn run audit` from repo root (plain `yarn audit` is Yarn's built-in). */

const { spawnSync } = require('node:child_process');

// Advisories that cannot be fixed without a major framework upgrade and whose
// impact does not apply to this codebase. Each entry must document why.
const IGNORED_ADVISORY_IDS = [
  // GHSA-qwww-vcr4-c8h2: react-router RSC CSRF bypass.
  // The advisory explicitly states this only affects the *unstable* RSC APIs,
  // which this project does not use.  The patched version (react-router >=8.3.0)
  // requires upgrading to React 19 and react-router v8 — a separate major
  // undertaking tracked in its own future PR.
  'GHSA-qwww-vcr4-c8h2',

  // GHSA-8j4g-w8fx-2239 / CVE-2026-69207: hono CORS middleware ReDoS.
  // Only affects applications using hono/cors with default (empty) allowHeaders.
  // packages/website/src/worker.ts uses plain Hono routing only — no cors()
  // middleware is imported or applied.
  // Fix: hono >=4.12.34 (pending upgrade).
  'GHSA-8j4g-w8fx-2239',

  // GHSA-f23p-vx2j-j53r / CVE-2026-71850: hono/jsx memo() data leakage.
  // Only affects server-side rendering via hono/jsx when memo() wraps a
  // component that reads ambient request context.  worker.ts uses c.html()
  // with plain string templates — no hono/jsx, no memo().
  // Fix: hono >=4.12.34 (pending upgrade).
  'GHSA-f23p-vx2j-j53r',

  // GHSA-54fx-42gc-7vw4 / CVE-2026-71848: hono languageDetector middleware ReDoS.
  // Only affects applications that use the languageDetector() middleware.
  // worker.ts registers no language detection middleware.
  // Fix: hono >=4.12.34 (pending upgrade).
  'GHSA-54fx-42gc-7vw4',

  // GHSA-mh99-v99m-4gvg / CVE-2026-14257: brace-expansion OOM via unbounded expansion.
  // Path: api > typeorm > glob > minimatch > brace-expansion.
  // The glob patterns in that chain (entity/migration file discovery) are
  // server-controlled constants defined in ormconfig.ts — not user-supplied
  // input — so this DoS vector is not reachable in practice.
  // The patched version (brace-expansion >=5.0.8) requires upgrading TypeORM to
  // v1.x (which replaces glob with tinyglobby) — a separate migration tracked in
  // its own future PR.
  'GHSA-mh99-v99m-4gvg',

  // GHSA-rgw5-rvv9-x895 / CVE-2026-69152: brace-expansion DoS (bypass of prior mitigation).
  // Path: api > typeorm > glob > minimatch > brace-expansion.
  // Same analysis as GHSA-mh99-v99m-4gvg above — patterns are server-controlled
  // constants, not user input. Fix requires the same TypeORM major upgrade.
  'GHSA-rgw5-rvv9-x895',

  // GHSA-5p4m-2wfm-xmqj / js-yaml quadratic CPU in !!omap resolution.
  // Path: api > @nestjs/swagger > js-yaml.
  // The js-yaml usage in @nestjs/swagger parses developer-authored OpenAPI
  // schema files at startup — not runtime user input — so this ReDoS vector
  // is not reachable from external requests.
  // The fix (js-yaml >=4.3.1) requires @nestjs/swagger to update its peer
  // dependency — a separate upgrade tracked in its own future PR.
  'GHSA-5p4m-2wfm-xmqj',

  // GHSA-vcc3-ghjq-m6fr / CVE-2026-45822: decode-uri-component DoS via
  // malformed percent-encoded input.
  // Path: api > @googlemaps/google-maps-services-js > query-string >
  // decode-uri-component.
  // Patched 0.5.0 is ESM-only and breaks Jest + the CJS google-maps /
  // query-string@7 stack (which pins decode-uri-component ^0.2.2).
  // Input here is Google Maps API response/query serialization, not
  // untrusted end-user URL decoding. Pin stays at 0.2.2 until query-string
  // / google-maps-services-js ship an ESM-compatible upgrade.
  'GHSA-vcc3-ghjq-m6fr',

  // GHSA-qr28-fpjm-wq7f / CVE-2026-118664: decode-uri-component quadratic
  // replace on malformed percent-encoded runs. Affects <=0.5.0, fixed in 0.5.1.
  // Same pin constraint as GHSA-vcc3-ghjq-m6fr: 0.5.x is ESM-only and breaks
  // the CJS query-string@7 stack used by @googlemaps/google-maps-services-js.
  // That client serializes outbound Maps request params, not inbound bodies.
  'GHSA-qr28-fpjm-wq7f',

  // GHSA-3g3m-2fjr-6pw4 / CVE-2026-118773: glob AbortSignal walk keeps reading
  // after cancel. Affects glob() and globStream() in glob 9–14.0.1.
  // Path: api > typeorm > glob ^10. TypeORM's DirectoryExportedClassesLoader
  // only calls glob.sync() on entity/migration globs from ormconfig — no
  // AbortSignal, and those patterns are server-controlled constants.
  // The fix (glob >=14.0.2) is a major; a global resolution would also break
  // packages/api's glob@7 devDependency (CJS callback API in add-entities.js).
  'GHSA-3g3m-2fjr-6pw4',

  // GHSA-g3hv-75wg-m249 / CVE-2026-118764: minimatch DoS via attacker-supplied
  // glob pattern amplification. Path: api > typeorm > glob > minimatch ^9.
  // Same reachability as the brace-expansion ignores above: patterns are
  // ormconfig constants, not user input. minimatch >=11 requires glob 14,
  // which is the same blocked upgrade as GHSA-3g3m-2fjr-6pw4.
  'GHSA-g3hv-75wg-m249',

  // GHSA-c859-jr93-m5j4 / CVE-2026-140006: minimatch.escape() can emit a
  // pattern that matches more or less than the literal input. First patched
  // release is minimatch 11.0.8. Path: api > typeorm > glob > minimatch ^9.
  // TypeORM only calls glob.sync() on ormconfig entity/migration globs; it
  // does not call minimatch.escape(), and those patterns are server-controlled
  // constants. Same blocked glob 14 upgrade as GHSA-g3hv-75wg-m249.
  'GHSA-c859-jr93-m5j4',

  // GHSA-c6wh-w8c3-cv3g / CVE-2026-144291: glob ignore patterns are bypassed
  // when root/cwd contains braces, because escape() omits magicalBraces.
  // Affects glob <=14.0.5. First patch is 14.0.6.
  // Path: api > typeorm > glob 10.5.0. DirectoryExportedClassesLoader calls
  // glob.sync(pattern) with no options, so the ignore list is empty and this
  // bypass cannot drop an exclusion. Patterns are ormconfig constants.
  // Same blocked glob 14 upgrade as GHSA-3g3m-2fjr-6pw4.
  'GHSA-c6wh-w8c3-cv3g',
];

function getAuditOptions() {
  return {
    level: 'moderate',
    groups: ['dependencies', 'optionalDependencies'],
  };
}

function parseAuditLines(lines) {
  return lines
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .filter((entry) => entry.type === 'auditAdvisory')
    .map((entry) => entry.data)
    .filter((data) => {
      const ghsaId = data?.advisory?.github_advisory_id;
      return !ghsaId || !IGNORED_ADVISORY_IDS.includes(ghsaId);
    });
}

function formatAuditFailureReport(lines) {
  const advisories = parseAuditLines(lines);
  const grouped = new Map();

  for (const advisoryData of advisories) {
    const advisory = advisoryData.advisory || {};
    const pathValue = advisoryData.resolution?.path || '(unknown path)';
    const ids = [
      advisory.github_advisory_id,
      ...(advisory.cves || []),
      ...(advisory.cvss ? [] : []),
    ].filter(Boolean);
    const key = [
      advisory.severity || 'unknown',
      advisory.module_name || '(unknown module)',
      ids.join(','),
      advisory.recommendation || 'none listed',
    ].join('|');

    if (!grouped.has(key)) {
      grouped.set(key, {
        severity: advisory.severity || 'unknown',
        moduleName: advisory.module_name || '(unknown module)',
        ids,
        recommendation: advisory.recommendation || 'none listed',
        paths: [],
      });
    }

    grouped.get(key).paths.push(pathValue);
  }

  const linesOut = ['Blocking advisories:'];
  for (const entry of grouped.values()) {
    const uniquePaths = [...new Set(entry.paths)].sort();
    linesOut.push(
      `- ${entry.severity} | ${entry.moduleName} | ${entry.ids.join(', ') || 'unknown advisory'} | fix: ${entry.recommendation} | paths: ${uniquePaths.length}`,
    );
    for (const advisoryPath of uniquePaths) {
      linesOut.push(`  - ${advisoryPath}`);
    }
  }

  return linesOut;
}

function run() {
  const { level, groups } = getAuditOptions();
  const spawnOptions = {
    cwd: process.cwd(),
    encoding: 'utf8',
    ...(process.platform === 'win32' ? { shell: true } : {}),
  };

  const result = spawnSync(
    'yarn',
    ['audit', '--json', '--level', level, '--groups', ...groups],
    spawnOptions,
  );

  const stdout = result.stdout || '';
  const stderr = result.stderr || '';
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let advisories = [];
  try {
    advisories = parseAuditLines(lines);
  } catch (error) {
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    console.error(`Failed to parse yarn audit output: ${error.message}`);
    process.exit(result.status || 1);
  }

  if (result.error) {
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    console.error(result.error.message);
    process.exit(1);
  }

  if (advisories.length === 0) {
    console.log('Passed yarn security audit.');
    process.exit(0);
  }

  console.log(formatAuditFailureReport(lines).join('\n'));
  process.exit(1);
}

if (require.main === module) {
  run();
}

module.exports = {
  formatAuditFailureReport,
  getAuditOptions,
};
