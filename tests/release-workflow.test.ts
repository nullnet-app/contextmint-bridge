import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

/**
 * Release guard. The bridge ships as a GitHub Release carrying the Chrome
 * and Safari extension zips and their SHA-256s — and nothing here is
 * published to npm (every workspace is `private`). These tests pin the parts of
 * `.github/workflows/release-please.yml`, the release-please config, and the
 * `@next` protocol job in `ci.yml` that are easy to break silently.
 */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WORKFLOWS = join(ROOT, '.github', 'workflows');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

interface Step {
  id?: string;
  name?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, unknown>;
  'working-directory'?: string;
}
interface Job {
  uses?: string;
  needs?: string | string[];
  if?: string;
  steps?: Step[];
  with?: Record<string, unknown>;
  secrets?: Record<string, unknown>;
}
interface Workflow {
  on?: Record<string, unknown>;
  jobs: Record<string, Job>;
}

const workflow = (file: string): Workflow =>
  parse(read(join('.github', 'workflows', file))) as Workflow;

const TAG_REF = '${{ needs.release-please.outputs.tag }}';
const VERSION_REF = '${{ needs.release-please.outputs.version }}';

/**
 * The two browser targets a release attaches, and the names the world
 * depends on. The Safari zip's name is a contract: nullnet-app/mcp-host-app
 * (plan 2026-09-25-contextmint-mac-v0, Task 6) downloads exactly
 * `releases/download/v${VERSION}/contextmint-bridge-safari-${VERSION}.zip`.
 */
const TARGETS = [
  { target: 'chrome', label: 'Chrome' },
  { target: 'safari', label: 'Safari' },
] as const;
const zipName = (target: string): string => `contextmint-bridge-${target}-\${VERSION}.zip`;

/** Runs a step's script the way Actions' default `bash` shell does. */
function runStep(
  script: string,
  opts: { cwd: string; env: Record<string, string>; bin?: string },
): SpawnSyncReturns<string> {
  const file = join(opts.cwd, '.step.sh');
  writeFileSync(file, script);
  return spawnSync('bash', ['--noprofile', '--norc', '-eo', 'pipefail', file], {
    cwd: opts.cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      ...opts.env,
      PATH: opts.bin ? `${opts.bin}:${process.env['PATH']}` : (process.env['PATH'] ?? ''),
    },
  });
}

describe('release-please.yml', () => {
  const wf = workflow('release-please.yml');

  it('calls the fleet reusable release-please with NULLNET_RELEASE_PAT', () => {
    const rp = wf.jobs['release-please'];
    expect(rp?.uses).toBe(
      'chrischall/workflows/.github/workflows/reusable-release-please.yml@main',
    );
    expect(rp?.secrets?.release_pat).toBe('${{ secrets.NULLNET_RELEASE_PAT }}');
    expect(rp?.with?.republish_tag).toBe('${{ inputs.republish_tag }}');
  });

  /** Jobs with a step that builds a target's zip (chrome-web-store only downloads one). */
  const zipJobsFor = (target: string): string[] =>
    Object.entries(wf.jobs)
      .filter(([, job]) =>
        (job.steps ?? []).some((s) => (s.run ?? '').includes(`zip -r "../../../${zipName(target)}"`)),
      )
      .map(([name]) => name);

  it.each(TARGETS)('has exactly one job that builds the $label zip', ({ target }) => {
    expect(zipJobsFor(target)).toHaveLength(1);
  });

  it('builds both zips in the same job: one checkout of the tag, one npm ci', () => {
    expect(zipJobsFor('safari')).toEqual(zipJobsFor('chrome'));
  });

  const zipJob = wf.jobs[zipJobsFor('chrome')[0] ?? ''] ?? ({ steps: [] } as Job);
  const steps = zipJob.steps ?? [];
  const index = (pred: (s: Step) => boolean): number => steps.findIndex(pred);
  const named = (name: string): number => index((s) => s.name === name);
  const checkout = index((s) => (s.uses ?? '').startsWith('actions/checkout@'));
  const detect = index((s) => (s.run ?? '').includes('test -f packages/extension-safari/package.json'));
  const attach = index((s) => (s.run ?? '').includes('gh release upload'));
  const detectId = steps[detect]?.id ?? '<no id>';
  const SAFARI_PRESENT = `steps.${detectId}.outputs.present == 'true'`;

  it('runs only when the reusable workflow reports a publish, and only from main', () => {
    const needs = [zipJob.needs].flat();
    expect(needs).toContain('release-please');
    expect(zipJob.if).toContain("needs.release-please.outputs.publish == 'true'");
    expect(zipJob.if).toContain("github.ref == 'refs/heads/main'");
  });

  it('checks out the release tag, once, before anything is built', () => {
    expect(checkout).toBeGreaterThanOrEqual(0);
    expect(steps[checkout]?.with?.ref).toBe(TAG_REF);
    // No other checkout in the job could swap the tree out from under a build.
    expect(steps.filter((s) => (s.uses ?? '').startsWith('actions/checkout@'))).toHaveLength(1);
  });

  it.each(TARGETS)(
    'builds the $label workspace from the tag and packages it after the build',
    ({ target, label }) => {
      const build = named(`Build ${label} extension`);
      const pack = named(`Package ${label} extension`);
      expect(build).toBeGreaterThan(checkout);
      expect(steps[build]?.run?.trim()).toBe(
        `npm run build --workspace=@fetchproxy/extension-${target}`,
      );
      expect(pack).toBeGreaterThan(build);
      const run = steps[pack]?.run ?? '';
      expect(run).toContain(`packages/extension-${target}/dist/manifest.json`);
      expect(run).toContain(`cd packages/extension-${target}/dist`);
      expect(run.indexOf(`cd packages/extension-${target}/dist`)).toBeLessThan(
        run.indexOf('zip -r'),
      );
      expect(run).toContain(`zip -r "../../../${zipName(target)}" .`);
    },
  );

  it('builds and packages BOTH targets before anything is attached', () => {
    // A Safari build or version-check failure must upload nothing at all.
    expect(attach).toBeGreaterThanOrEqual(0);
    for (const { label } of TARGETS) {
      expect(named(`Package ${label} extension`), label).toBeLessThan(attach);
    }
  });

  it('takes VERSION from the reusable workflow output, through env', () => {
    for (const s of steps.filter((s) => (s.run ?? '').includes('${VERSION}'))) {
      expect(s.env?.VERSION, s.name).toBe(VERSION_REF);
    }
  });

  it('skips Safari only when the tag predates packages/extension-safari', () => {
    // v1.0.0 has no Safari package; a republish of it must still attach Chrome.
    expect(detect).toBeGreaterThan(checkout);
    expect(detect).toBeLessThan(named('Build Safari extension'));
    expect(steps[detect]?.id).toBeTruthy();
    for (const label of ['Build Safari extension', 'Package Safari extension']) {
      expect(steps[named(label)]?.if, label).toBe(SAFARI_PRESENT);
    }
    // Chrome is never conditional, and nothing else is skippable.
    for (const s of steps) {
      if (s.if !== undefined) expect([SAFARI_PRESENT], s.name).toContain(s.if);
    }
    expect(steps[attach]?.if).toBeUndefined();
    expect(steps[attach]?.env?.SAFARI).toBe(`\${{ steps.${detectId}.outputs.present }}`);
  });

  it('never overwrites a published asset', () => {
    expect(steps[attach]?.run).not.toContain('--clobber');
  });

  describe('Safari package detection (executed)', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'cmb-detect-'));
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const detectIn = (withPackage: boolean): { out: string; stdout: string; status: number | null } => {
      if (withPackage) {
        mkdirSync(join(dir, 'packages/extension-safari'), { recursive: true });
        writeFileSync(join(dir, 'packages/extension-safari/package.json'), '{}');
      }
      const out = join(dir, 'github_output');
      writeFileSync(out, '');
      const r = runStep(steps[detect]?.run ?? 'exit 99', {
        cwd: dir,
        env: { GITHUB_OUTPUT: out, RELEASE_TAG: 'v1.0.0', ...(steps[detect]?.env as object) },
      });
      return { out: readFileSync(out, 'utf8'), stdout: r.stdout, status: r.status };
    };

    it('reports present=true when the tag has the package', () => {
      const r = detectIn(true);
      expect(r.status).toBe(0);
      expect(r.out).toBe('present=true\n');
    });

    it('reports present=false with a ::notice:: when the tag predates it', () => {
      const r = detectIn(false);
      expect(r.status).toBe(0);
      expect(r.out).toBe('present=false\n');
      expect(r.stdout).toMatch(/^::notice::.*extension-safari/m);
    });
  });

  describe.each(TARGETS)('Package $label extension (executed)', ({ target, label }) => {
    let dir: string;
    const dist = (): string => join(dir, `packages/extension-${target}/dist`);
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), `cmb-pack-${target}-`));
      mkdirSync(join(dist(), 'icons'), { recursive: true });
      writeFileSync(join(dist(), 'background.js'), '// bundle\n');
      writeFileSync(join(dist(), 'icons/16.png'), 'png');
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const pack = (manifestVersion: string): SpawnSyncReturns<string> => {
      writeFileSync(join(dist(), 'manifest.json'), JSON.stringify({ version: manifestVersion }));
      return runStep(steps[named(`Package ${label} extension`)]?.run ?? 'exit 99', {
        cwd: dir,
        env: { VERSION: '1.2.3' },
      });
    };

    it(`zips dist/ with manifest.json at the zip root, as contextmint-bridge-${target}-1.2.3.zip`, () => {
      const r = pack('1.2.3');
      expect(r.status, r.stderr).toBe(0);
      const zip = join(dir, `contextmint-bridge-${target}-1.2.3.zip`);
      expect(existsSync(zip)).toBe(true);
      const entries = spawnSync('unzip', ['-Z1', zip], { encoding: 'utf8' })
        .stdout.split('\n')
        .filter(Boolean);
      expect(entries).toContain('manifest.json');
      expect(entries).toContain('background.js');
      expect(entries).toContain('icons/16.png');
      expect(entries.some((e) => e.includes('dist/'))).toBe(false);
    });

    it('refuses to zip a manifest whose version disagrees with the release', () => {
      const r = pack('1.2.2');
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain('refusing to zip');
      expect(existsSync(join(dir, `contextmint-bridge-${target}-1.2.3.zip`))).toBe(false);
    });
  });

  describe('Attach artifacts to release (executed against a fake gh)', () => {
    let dir: string;
    let bin: string;
    const log = (): string[] =>
      existsSync(join(dir, 'gh.log'))
        ? readFileSync(join(dir, 'gh.log'), 'utf8').split('\n').filter(Boolean)
        : [];
    const uploaded = (name: string): string => readFileSync(join(dir, 'uploaded', name), 'utf8');
    const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'cmb-attach-'));
      bin = join(dir, 'bin');
      mkdirSync(bin);
      mkdirSync(join(dir, 'uploaded'));
      mkdirSync(join(dir, 'work'));
      // A GitHub Release in miniature: `assets` lists what it serves,
      // `published/` holds those bytes, `uploaded/` what this run sent.
      writeFileSync(
        join(bin, 'gh'),
        `#!/usr/bin/env bash
set -euo pipefail
R=${JSON.stringify(dir)}
echo "$*" >> "$R/gh.log"
case "$1 $2" in
  "release view") cat "$R/assets" ;;
  "release upload") cp "$4" "$R/uploaded/"; basename "$4" >> "$R/assets" ;;
  "release download") cp "$R/published/$5" "$7/" ;;
  *) echo "fake gh: unexpected $*" >&2; exit 2 ;;
esac
`,
      );
      chmodSync(join(bin, 'gh'), 0o755);
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    /** `published` = assets the release already serves, name → bytes. */
    const attachRun = (opts: {
      safari: string;
      published?: Record<string, string>;
      built?: string[];
    }): SpawnSyncReturns<string> => {
      const published = opts.published ?? {};
      mkdirSync(join(dir, 'published'));
      for (const [name, body] of Object.entries(published)) {
        writeFileSync(join(dir, 'published', name), body);
      }
      writeFileSync(join(dir, 'assets'), Object.keys(published).map((n) => `${n}\n`).join(''));
      for (const name of opts.built ?? []) writeFileSync(join(dir, 'work', name), `rebuilt ${name}`);
      return runStep(steps[attach]?.run ?? 'exit 99', {
        cwd: join(dir, 'work'),
        bin,
        env: {
          GH_TOKEN: 'x',
          VERSION: '1.2.3',
          RELEASE_TAG: 'v1.2.3',
          SAFARI: opts.safari,
        },
      });
    };
    const CHROME = 'contextmint-bridge-chrome-1.2.3.zip';
    const SAFARI = 'contextmint-bridge-safari-1.2.3.zip';
    const uploads = (): string[] =>
      log()
        .filter((l) => l.startsWith('release upload'))
        .map((l) => l.split(' ')[3] ?? '');

    it('attaches both pairs to a fresh release, each digest in sha256sum format', () => {
      const r = attachRun({ safari: 'true', built: [CHROME, SAFARI] });
      expect(r.status, r.stderr).toBe(0);
      expect(uploads()).toEqual([CHROME, `${CHROME}.sha256`, SAFARI, `${SAFARI}.sha256`]);
      expect(uploaded(`${SAFARI}.sha256`)).toBe(`${sha(`rebuilt ${SAFARI}`)}  ${SAFARI}\n`);
      expect(uploaded(`${CHROME}.sha256`)).toBe(`${sha(`rebuilt ${CHROME}`)}  ${CHROME}\n`);
    });

    it('attaches only the Chrome pair for a tag that predates the Safari package', () => {
      const r = attachRun({ safari: 'false', built: [CHROME] });
      expect(r.status, r.stderr).toBe(0);
      expect(uploads()).toEqual([CHROME, `${CHROME}.sha256`]);
    });

    it('refuses to run when the Safari detection output is missing', () => {
      const r = attachRun({ safari: '', built: [CHROME, SAFARI] });
      expect(r.status).not.toBe(0);
      expect(uploads()).toEqual([]);
    });

    it('finishes a part-failed release: Chrome left alone, the Safari pair added', () => {
      const r = attachRun({
        safari: 'true',
        published: { [CHROME]: 'published chrome', [`${CHROME}.sha256`]: 'published digest' },
        built: [CHROME, SAFARI],
      });
      expect(r.status, r.stderr).toBe(0);
      expect(uploads()).toEqual([SAFARI, `${SAFARI}.sha256`]);
    });

    it('hashes the zip the release already serves, never the rebuild', () => {
      const r = attachRun({
        safari: 'true',
        published: {
          [CHROME]: 'published chrome',
          [`${CHROME}.sha256`]: 'published digest',
          [SAFARI]: 'published safari',
        },
        built: [CHROME, SAFARI],
      });
      expect(r.status, r.stderr).toBe(0);
      expect(log()).toContain(`release download v1.2.3 --pattern ${SAFARI} --dir .`);
      expect(uploads()).toEqual([`${SAFARI}.sha256`]);
      expect(uploaded(`${SAFARI}.sha256`)).toBe(`${sha('published safari')}  ${SAFARI}\n`);
    });

    it.each([CHROME, SAFARI])(
      'refuses a lone %s digest before uploading anything for either target',
      (lone) => {
        const r = attachRun({
          safari: 'true',
          published: { [`${lone}.sha256`]: 'orphan digest' },
          built: [CHROME, SAFARI],
        });
        expect(r.status).not.toBe(0);
        expect(r.stderr).toContain(`carries ${lone}.sha256 but not ${lone}`);
        expect(uploads()).toEqual([]);
      },
    );
  });
});

/**
 * The Chrome Web Store job: after attach-extension, it uploads the EXACT zip
 * the release carries (downloaded and checked against its .sha256, never
 * rebuilt) through the v2 API and submits it for review. Until the owner has
 * configured it, it skips green with a notice naming what is missing.
 */
describe('release-please.yml chrome-web-store job', () => {
  const wf = workflow('release-please.yml');
  const job = (wf.jobs['chrome-web-store'] ?? { steps: [] }) as Job & {
    permissions?: Record<string, string>;
    env?: Record<string, string>;
  };
  const steps = job.steps ?? [];
  const named = (name: string): Step | undefined => steps.find((s) => s.name === name);
  const config = named('Check the Chrome Web Store configuration');
  const download = named("Download the release's Chrome zip");
  const auth = steps.find((s) => (s.uses ?? '').startsWith('google-github-actions/auth@'));
  const submit = named('Upload to the Chrome Web Store and submit for review');
  const READY = `steps.${config?.id ?? '<no id>'}.outputs.ready == 'true'`;
  const VARS = ['CWS_PUBLISHER_ID', 'CWS_ITEM_ID', 'CWS_WORKLOAD_IDENTITY_PROVIDER', 'CWS_SERVICE_ACCOUNT'];

  it('runs after the zips are attached, on a publish, from main only', () => {
    expect([job.needs].flat()).toEqual(expect.arrayContaining(['release-please', 'attach-extension']));
    expect(job.if).toContain("needs.release-please.outputs.publish == 'true'");
    expect(job.if).toContain("github.ref == 'refs/heads/main'");
  });

  it('is also driven by a republish_tag dispatch (publish covers both paths)', () => {
    // `publish` is the reusable workflow's fold of release_created and
    // republish_tag; release_created alone would leave a failed store upload
    // with no retry.
    expect(job.if).not.toContain('release_created');
  });

  it('reads contents and mints an OIDC token, nothing more', () => {
    expect(job.permissions).toEqual({ contents: 'read', 'id-token': 'write' });
  });

  it('never rebuilds: no checkout, no npm, no zip', () => {
    expect(steps.some((s) => (s.uses ?? '').startsWith('actions/checkout@'))).toBe(false);
    for (const s of steps) {
      expect(s.run ?? '', s.name).not.toMatch(/\bnpm\b|zip -r/);
    }
  });

  it('checks the configuration first, and every later step waits on it', () => {
    expect(steps[0]).toBe(config);
    expect(config?.id).toBeTruthy();
    for (const s of steps.slice(1)) expect(s.if, s.name).toBe(READY);
    for (const v of VARS) expect(config?.env?.[v] ?? job.env?.[v], v).toBe(`\${{ vars.${v} }}`);
  });

  it('downloads the release asset and its digest, and checks one against the other', () => {
    const run = download?.run ?? '';
    expect(run).toContain('gh release download "$RELEASE_TAG"');
    expect(run).toContain('--pattern "$ZIP"');
    expect(run).toContain('--pattern "$ZIP.sha256"');
    expect(run).toContain('sha256sum -c "$ZIP.sha256"');
    expect(download?.env?.RELEASE_TAG).toBe(TAG_REF);
    expect(download?.env?.VERSION).toBe(VERSION_REF);
    expect(steps.indexOf(download as Step)).toBeLessThan(steps.indexOf(submit as Step));
  });

  it('authenticates by Workload Identity Federation, pinned, scoped to the Chrome Web Store', () => {
    expect(auth?.uses).toMatch(/^google-github-actions\/auth@v\d+\.\d+\.\d+$/);
    expect(auth?.with).toMatchObject({
      workload_identity_provider: '${{ vars.CWS_WORKLOAD_IDENTITY_PROVIDER }}',
      service_account: '${{ vars.CWS_SERVICE_ACCOUNT }}',
      token_format: 'access_token',
      access_token_scopes: 'https://www.googleapis.com/auth/chromewebstore',
      create_credentials_file: false,
      export_environment_variables: false,
    });
    // No long-lived key anywhere.
    expect(auth?.with).not.toHaveProperty('credentials_json');
    expect(submit?.env?.CWS_TOKEN).toBe(`\${{ steps.${auth?.id ?? '<no id>'}.outputs.access_token }}`);
  });

  it('uses the v2 API and never cancels, rolls back or skips review', () => {
    const run = submit?.run ?? '';
    expect(run).toContain('https://chromewebstore.googleapis.com');
    expect(run).toContain('/upload/v2/$ITEM:upload');
    expect(run).toContain('/v2/$ITEM:fetchStatus');
    expect(run).toContain('/v2/$ITEM:publish');
    expect(run).not.toMatch(/cancelSubmission|rollback|setPublishedDeployPercentage|skipReview/);
    expect(submit?.env?.VERSION).toBe(VERSION_REF);
  });

  describe('configuration check (executed)', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'cmb-cws-config-'));
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const check = (vars: Record<string, string>) => {
      const out = join(dir, 'out');
      writeFileSync(out, '');
      const r = runStep(config?.run ?? 'exit 99', {
        cwd: dir,
        env: { GITHUB_OUTPUT: out, ...Object.fromEntries(VARS.map((v) => [v, ''])), ...vars },
      });
      return { ...r, out: readFileSync(out, 'utf8') };
    };

    it('skips green with a ::notice:: naming every unset variable', () => {
      const r = check({});
      expect(r.status).toBe(0);
      expect(r.out).toBe('ready=false\n');
      const notice = r.stdout.split('\n').find((l) => l.startsWith('::notice::')) ?? '';
      for (const v of VARS) expect(notice, v).toContain(v);
      expect(notice).toContain('docs/RELEASING.md');
    });

    it('names only what is missing', () => {
      const r = check({ CWS_PUBLISHER_ID: 'pub', CWS_ITEM_ID: 'item', CWS_SERVICE_ACCOUNT: 'sa@x' });
      expect(r.out).toBe('ready=false\n');
      expect(r.stdout).toMatch(/::notice::.*CWS_WORKLOAD_IDENTITY_PROVIDER/);
      expect(r.stdout).not.toMatch(/::notice::.*CWS_ITEM_ID/);
    });

    it('is ready once all four are set', () => {
      const r = check(Object.fromEntries(VARS.map((v) => [v, 'x'])));
      expect(r.status).toBe(0);
      expect(r.out).toBe('ready=true\n');
      expect(r.stdout).not.toMatch(/::notice::/);
    });
  });

  describe("download (executed against a fake gh)", () => {
    let dir: string;
    let bin: string;
    const ZIP = 'contextmint-bridge-chrome-1.9.0.zip';
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'cmb-cws-dl-'));
      bin = join(dir, 'bin');
      mkdirSync(bin);
      mkdirSync(join(dir, 'published'));
      mkdirSync(join(dir, 'work'));
      writeFileSync(
        join(bin, 'gh'),
        `#!/usr/bin/env bash
set -euo pipefail
R=${JSON.stringify(dir)}
echo "$*" >> "$R/gh.log"
[ "$1 $2" = "release download" ] || { echo "fake gh: unexpected $*" >&2; exit 2; }
shift 3
dest=.
pats=()
while [ $# -gt 0 ]; do
  case "$1" in --pattern) pats+=("$2"); shift 2 ;; --dir) dest="$2"; shift 2 ;; *) shift ;; esac
done
for p in "\${pats[@]}"; do
  [ -f "$R/published/$p" ] || { echo "no asset $p" >&2; exit 1; }
  cp "$R/published/$p" "$dest/"
done
`,
      );
      chmodSync(join(bin, 'gh'), 0o755);
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const publish = (zip: string, digestOf: string): void => {
      writeFileSync(join(dir, 'published', ZIP), zip);
      const digest = createHash('sha256').update(digestOf).digest('hex');
      writeFileSync(join(dir, 'published', `${ZIP}.sha256`), `${digest}  ${ZIP}\n`);
    };
    const dl = () =>
      runStep(download?.run ?? 'exit 99', {
        cwd: join(dir, 'work'),
        bin,
        env: { GH_TOKEN: 'x', VERSION: '1.9.0', RELEASE_TAG: 'v1.9.0' },
      });

    it('takes the published zip when it matches the published digest', () => {
      publish('the published zip', 'the published zip');
      const r = dl();
      expect(r.status, r.stderr).toBe(0);
      expect(readFileSync(join(dir, 'work', ZIP), 'utf8')).toBe('the published zip');
    });

    it('refuses a zip that does not match its digest', () => {
      publish('tampered', 'the published zip');
      const r = dl();
      expect(r.status).not.toBe(0);
    });

    it('fails when the release carries no Chrome zip', () => {
      const r = dl();
      expect(r.status).not.toBe(0);
    });
  });

  describe('upload and submit (executed against a fake curl)', () => {
    let dir: string;
    let bin: string;
    const TOKEN = 'ya29.not-a-real-token';
    const ZIP = 'contextmint-bridge-chrome-1.9.0.zip';
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'cmb-cws-'));
      bin = join(dir, 'bin');
      mkdirSync(bin);
      mkdirSync(join(dir, 'responses'));
      mkdirSync(join(dir, 'work'));
      mkdirSync(join(dir, 'tmp'));
      writeFileSync(join(dir, 'work', ZIP), 'zip bytes');
      // The Chrome Web Store in miniature. A response file is the HTTP status
      // on its first line, then the body; `<op>.<n>` answers the n-th call.
      writeFileSync(
        join(bin, 'curl'),
        `#!/usr/bin/env bash
set -euo pipefail
R=${JSON.stringify(dir)}
out=/dev/null; method=GET; url=; upload=; data=; auth=
while [ $# -gt 0 ]; do
  case "$1" in
    -o) out="$2"; shift 2 ;;
    -w) shift 2 ;;
    -X) method="$2"; shift 2 ;;
    -T) upload="$2"; shift 2 ;;
    -H) case "$2" in @*) auth="$(cat "\${2#@}")" ;; esac; shift 2 ;;
    --data|-d) data="$2"; shift 2 ;;
    https://*) url="$1"; shift ;;
    *) shift ;;
  esac
done
op="\${url##*:}"
n=$(( $(cat "$R/count.$op" 2>/dev/null || echo 0) + 1 ))
echo "$n" > "$R/count.$op"
echo "$method $url upload=$upload data=$data" >> "$R/curl.log"
echo "$auth" >> "$R/auth.log"
f="$R/responses/$op.$n"
[ -f "$f" ] || f="$R/responses/$op"
head -1 "$f" | tr -d '\\n'
tail -n +2 "$f" > "$out"
`,
      );
      chmodSync(join(bin, 'curl'), 0o755);
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const respond = (op: string, status: number, body: unknown): void =>
      writeFileSync(join(dir, 'responses', op), `${status}\n${JSON.stringify(body)}\n`);
    const calls = (): string[] =>
      existsSync(join(dir, 'curl.log'))
        ? readFileSync(join(dir, 'curl.log'), 'utf8').split('\n').filter(Boolean)
        : [];
    const ops = (): string[] => calls().map((c) => (c.split(' ')[1] ?? '').split(':').at(-1) ?? '');
    const status = (published?: string, submitted?: { state: string; version: string }) => ({
      name: 'publishers/pub/items/item',
      itemId: 'item',
      ...(published
        ? { publishedItemRevisionStatus: { state: 'PUBLISHED', distributionChannels: [{ deployPercentage: 100, crxVersion: published }] } }
        : {}),
      ...(submitted
        ? { submittedItemRevisionStatus: { state: submitted.state, distributionChannels: [{ crxVersion: submitted.version }] } }
        : {}),
    });
    const go = () =>
      runStep(submit?.run ?? 'exit 99', {
        cwd: join(dir, 'work'),
        bin,
        env: {
          CWS_TOKEN: TOKEN,
          CWS_PUBLISHER_ID: 'pub',
          CWS_ITEM_ID: 'item',
          VERSION: '1.9.0',
          RUNNER_TEMP: join(dir, 'tmp'),
          GITHUB_STEP_SUMMARY: join(dir, 'summary'),
          POLL_SECONDS: '0',
          POLL_LIMIT: '3',
        },
      });
    const API = 'https://chromewebstore.googleapis.com';

    it('uploads the zip, then submits it for review, with the bearer header from a file', () => {
      respond('fetchStatus', 200, status('1.8.0'));
      respond('upload', 200, { itemId: 'item', crxVersion: '1.9.0', uploadState: 'SUCCEEDED' });
      respond('publish', 200, { itemId: 'item', state: 'PENDING_REVIEW' });
      const r = go();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(calls()).toEqual([
        `GET ${API}/v2/publishers/pub/items/item:fetchStatus upload= data=`,
        `POST ${API}/upload/v2/publishers/pub/items/item:upload upload=${ZIP} data=`,
        `POST ${API}/v2/publishers/pub/items/item:publish upload= data={"publishType":"DEFAULT_PUBLISH"}`,
      ]);
      expect(readFileSync(join(dir, 'auth.log'), 'utf8').trim().split('\n')).toEqual(
        Array(3).fill(`Authorization: Bearer ${TOKEN}`),
      );
      expect(r.stdout).toMatch(/^::notice::.*1\.9\.0.*PENDING_REVIEW/m);
    });

    it('never prints the token, and leaves no header file behind', () => {
      respond('fetchStatus', 200, status('1.8.0'));
      respond('upload', 400, { error: { code: 400, message: 'boom' } });
      const r = go();
      expect(r.stdout + r.stderr).not.toContain(TOKEN);
      expect(readdirSync(join(dir, 'tmp'))).toEqual([]);
    });

    it('polls an upload that is still in progress until it succeeds', () => {
      respond('fetchStatus', 200, status('1.8.0'));
      writeFileSync(
        join(dir, 'responses', 'fetchStatus.2'),
        `200\n${JSON.stringify({ ...status('1.8.0'), lastAsyncUploadState: 'IN_PROGRESS' })}\n`,
      );
      writeFileSync(
        join(dir, 'responses', 'fetchStatus.3'),
        `200\n${JSON.stringify({ ...status('1.8.0'), lastAsyncUploadState: 'SUCCEEDED' })}\n`,
      );
      respond('upload', 200, { itemId: 'item', uploadState: 'IN_PROGRESS' });
      respond('publish', 200, { itemId: 'item', state: 'PENDING_REVIEW' });
      const r = go();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(ops()).toEqual(['fetchStatus', 'upload', 'fetchStatus', 'fetchStatus', 'publish']);
    });

    const asyncUpload = (final: Record<string, unknown>): void => {
      respond('fetchStatus', 200, status('1.8.0'));
      writeFileSync(
        join(dir, 'responses', 'fetchStatus.2'),
        `200\n${JSON.stringify({ ...status('1.8.0'), ...final })}\n`,
      );
      respond('upload', 200, { itemId: 'item', uploadState: 'IN_PROGRESS' });
      respond('publish', 200, { itemId: 'item', state: 'PENDING_REVIEW' });
    };

    it('checks the version the LAST poll reports when an upload finishes later', () => {
      asyncUpload({ lastAsyncUploadState: 'SUCCEEDED', crxVersion: '1.8.9' });
      const r = go();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*read version 1\.8\.9/m);
      expect(ops()).not.toContain('publish');
    });

    it('quotes the poll answer, not the first upload answer, when a later upload FAILS', () => {
      asyncUpload({ lastAsyncUploadState: 'FAILED', itemError: [{ error_detail: 'manifest-marker' }] });
      const r = go();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*ended FAILED.*manifest-marker/m);
      expect(ops()).not.toContain('publish');
    });

    it('says so when the store reports no version for a later upload, and still submits', () => {
      asyncUpload({ lastAsyncUploadState: 'SUCCEEDED' });
      const r = go();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout).toMatch(/^::notice::.*did not report the uploaded version/m);
      expect(ops()).toEqual(['fetchStatus', 'upload', 'fetchStatus', 'publish']);
    });

    it('gives up on an upload that never finishes, without publishing', () => {
      respond('fetchStatus', 200, status('1.8.0'));
      writeFileSync(
        join(dir, 'responses', 'fetchStatus.2'),
        `200\n${JSON.stringify({ ...status('1.8.0'), lastAsyncUploadState: 'IN_PROGRESS' })}\n`,
      );
      for (const n of [3, 4, 5]) {
        writeFileSync(
          join(dir, 'responses', `fetchStatus.${n}`),
          `200\n${JSON.stringify({ ...status('1.8.0'), lastAsyncUploadState: 'IN_PROGRESS' })}\n`,
        );
      }
      respond('upload', 200, { itemId: 'item', uploadState: 'IN_PROGRESS' });
      const r = go();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*still IN_PROGRESS/m);
      expect(ops()).not.toContain('publish');
    });

    it.each([
      { what: 'an API error', upload: [400, { error: { code: 400, message: 'Invalid version.' } }], expect: 'Invalid version.' },
      { what: 'a FAILED upload', upload: [200, { uploadState: 'FAILED' }], expect: 'FAILED' },
      { what: 'a package of the wrong version', upload: [200, { uploadState: 'SUCCEEDED', crxVersion: '1.8.9' }], expect: '1.8.9' },
    ] as const)('fails on $what with Google’s answer, and never publishes', ({ upload, expect: message }) => {
      respond('fetchStatus', 200, status('1.8.0'));
      respond('upload', upload[0], upload[1]);
      const r = go();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(new RegExp(`^::error::.*${message.replace(/\./g, '\\.')}`, 'm'));
      expect(ops()).toEqual(['fetchStatus', 'upload']);
    });

    it('fails on a publish error with Google’s message', () => {
      respond('fetchStatus', 200, status('1.8.0'));
      respond('upload', 200, { crxVersion: '1.9.0', uploadState: 'SUCCEEDED' });
      respond('publish', 403, { error: { code: 403, message: 'The caller does not have permission' } });
      const r = go();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*HTTP 403.*The caller does not have permission/m);
    });

    it('fails on a status error before uploading anything', () => {
      respond('fetchStatus', 404, { error: { code: 404, message: 'Item not found.' } });
      const r = go();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*Item not found\./m);
      expect(ops()).toEqual(['fetchStatus']);
    });

    it('surfaces publish warnings as ::warning::', () => {
      respond('fetchStatus', 200, status('1.8.0'));
      respond('upload', 200, { crxVersion: '1.9.0', uploadState: 'SUCCEEDED' });
      respond('publish', 200, {
        state: 'PENDING_REVIEW',
        warningInfo: { warnings: [{ reason: 'SOME_REASON', description: 'Something to look at.' }] },
      });
      const r = go();
      expect(r.status).toBe(0);
      expect(r.stdout).toMatch(/^::warning::.*SOME_REASON.*Something to look at\./m);
    });

    it.each([
      { what: 'already published', s: status('1.9.0') },
      { what: 'newer in the store', s: status('2.0.0') },
      { what: 'already in review', s: status('1.8.0', { state: 'PENDING_REVIEW', version: '1.9.0' }) },
      { what: 'already approved and staged', s: status('1.8.0', { state: 'STAGED', version: '1.9.0' }) },
    ])('skips with a ::notice:: when this version is $what', ({ s }) => {
      respond('fetchStatus', 200, s);
      const r = go();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout).toMatch(/^::notice::/m);
      expect(ops()).toEqual(['fetchStatus']);
    });

    it.each(['PENDING_REVIEW', 'STAGED'])(
      'never supersedes another version that is %s: warns with the remedy',
      (state) => {
        respond('fetchStatus', 200, status('1.8.0', { state, version: '1.8.5' }));
        const r = go();
        expect(r.status).toBe(0);
        expect(r.stdout).toMatch(new RegExp(`^::warning::.*1\\.8\\.5 is ${state}.*republish_tag`, 'm'));
        expect(ops()).toEqual(['fetchStatus']);
      },
    );
  });
});

describe('no workflow publishes to npm', () => {
  const files = readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f));

  it.each(files)('%s never runs npm publish', (file) => {
    const wf = workflow(file);
    for (const [name, job] of Object.entries(wf.jobs ?? {})) {
      for (const step of job.steps ?? []) {
        expect(step.run ?? '', `${file} → ${name}`).not.toMatch(/\bnpm\s+publish\b/);
        expect(step.uses ?? '', `${file} → ${name}`).not.toMatch(/npm-publish/);
      }
    }
  });
});

describe('release-please config', () => {
  const config = JSON.parse(read('release-please-config.json'));
  const manifest = JSON.parse(read('.release-please-manifest.json'));
  const pkg = config.packages?.['.'];

  it('is one root node package', () => {
    expect(Object.keys(config.packages)).toEqual(['.']);
    expect(pkg['release-type']).toBe('node');
  });

  it('bumps both workspace package.jsons and the Chrome manifest', () => {
    const extra = (pkg['extra-files'] as { type: string; path: string; jsonpath: string }[]).map(
      (f) => `${f.type}:${f.path}:${f.jsonpath}`,
    );
    expect(extra).toEqual(
      expect.arrayContaining([
        'json:packages/extension-chrome/package.json:$.version',
        'json:packages/extension-core/package.json:$.version',
        'json:packages/extension-chrome/manifest.json:$.version',
      ]),
    );
    for (const f of pkg['extra-files']) expect(existsSync(join(ROOT, f.path)), f.path).toBe(true);
  });

  it('bumps every workspace package.json, so a new package cannot be forgotten', () => {
    const paths = (pkg['extra-files'] as { path: string; jsonpath: string }[])
      .filter((f) => f.jsonpath === '$.version')
      .map((f) => f.path);
    const workspaces = readdirSync(join(ROOT, 'packages'))
      .map((p) => `packages/${p}/package.json`)
      .filter((p) => existsSync(join(ROOT, p)));
    expect(workspaces.length).toBeGreaterThan(0);
    for (const ws of workspaces) expect(paths, ws).toContain(ws);
  });

  it('bumps the Safari container app’s MARKETING_VERSION, by its inline marker', () => {
    // A `generic` updater rewrites only the line carrying
    // `x-release-please-version`, so apple/project.yml keeps its comments and
    // its build number (CURRENT_PROJECT_VERSION is the deploy workflow's). The
    // container, its appex and manifest.json must carry one version, or App
    // Store validation refuses the upload. tests/apple-project.test.ts pins the
    // marker's line.
    const entries = (pkg['extra-files'] as (string | { type: string; path: string })[]).filter(
      (f) => (typeof f === 'string' ? f : f.path) === 'apple/project.yml',
    );
    expect(entries).toEqual([{ type: 'generic', path: 'apple/project.yml' }]);
  });

  it('keeps the workspace dependency version-free, so a release bump cannot strand it', () => {
    // release-please moves every workspace `version` but never an
    // inter-workspace range. The first release takes extension-core from
    // 3.2.2 to 1.0.0; a `^3.2.2` range would then no longer match the
    // workspace, and `npm ci` goes to the registry for a private package
    // that was never published (404). `*` always resolves to the workspace.
    for (const p of ['extension-chrome', 'extension-safari']) {
      const browser = JSON.parse(read(`packages/${p}/package.json`));
      expect(browser.dependencies['@fetchproxy/extension-core'], p).toBe('*');
    }
  });

  it('tags plain vX.Y.Z', () => {
    expect(config['include-v-in-tag']).toBe(true);
    expect(config['include-component-in-tag']).toBe(false);
  });

  it('only forces release-as 1.0.0 until v1.0.0 has shipped', () => {
    const problem = releaseAsProblem({
      releaseAs: pkg['release-as'],
      manifestVersion: manifest['.'],
      changelog: existsSync(join(ROOT, 'CHANGELOG.md')) ? read('CHANGELOG.md') : '',
      headRef: process.env['GITHUB_HEAD_REF'] ?? '',
    });
    expect(problem).toBeNull();
  });
});

/**
 * Why `"release-as": "1.0.0"` must not be in the release-please config right
 * now, or null when it may be.
 *
 * It exists only to force the FIRST bridge release to 1.0.0 (a fresh product,
 * not fetchproxy 3.x). It cannot be caught by the manifest outgrowing 1.0.0:
 * while it is set, release-please pins every release to 1.0.0, so the
 * manifest never moves past it. What does change is CHANGELOG.md — v1.0.0's
 * release PR writes its first `## [1.0.0]` entry. That PR is the one place
 * the entry and `release-as` may coexist (release-please cannot drop the
 * config key itself); everywhere else — main right after it merges, and every
 * later PR — it means v1.0.0 has shipped and the key must go.
 */
function releaseAsProblem(input: {
  releaseAs: unknown;
  manifestVersion: string;
  changelog: string;
  headRef: string;
}): string | null {
  const { releaseAs, manifestVersion, changelog, headRef } = input;
  if (releaseAs === undefined) return null;
  if (releaseAs !== '1.0.0') return `release-as is ${String(releaseAs)}, expected 1.0.0 or absent`;
  if (manifestVersion !== '0.0.0' && manifestVersion !== '1.0.0') {
    return `release-as 1.0.0 survived a manifest of ${manifestVersion}`;
  }
  const shipped = /^##\s+\[?1\.0\.0\]?(?:\s|\(|$)/m.test(changelog);
  if (shipped && !headRef.startsWith('release-please--')) {
    return 'CHANGELOG.md has a 1.0.0 entry, so v1.0.0 shipped: delete release-as from release-please-config.json';
  }
  return null;
}

describe('releaseAsProblem', () => {
  const FIRST_ENTRY =
    '# Changelog\n\n## [1.0.0](https://github.com/nullnet-app/contextmint-bridge/compare/v0.0.0...v1.0.0) (2026-09-26)\n\n### Features\n';
  const base = { releaseAs: '1.0.0', manifestVersion: '0.0.0', changelog: '', headRef: '' };

  it('allows no release-as at all', () => {
    expect(releaseAsProblem({ ...base, releaseAs: undefined, changelog: FIRST_ENTRY })).toBeNull();
  });

  it('allows release-as 1.0.0 before the first release', () => {
    expect(releaseAsProblem(base)).toBeNull();
  });

  it('allows it on the v1.0.0 release PR itself', () => {
    expect(
      releaseAsProblem({
        ...base,
        manifestVersion: '1.0.0',
        changelog: FIRST_ENTRY,
        headRef: 'release-please--branches--main',
      }),
    ).toBeNull();
  });

  it('fails on main once the v1.0.0 release PR has merged', () => {
    expect(releaseAsProblem({ ...base, manifestVersion: '1.0.0', changelog: FIRST_ENTRY })).toMatch(
      /delete release-as/,
    );
  });

  it('fails on any other PR after v1.0.0 shipped', () => {
    expect(
      releaseAsProblem({
        ...base,
        manifestVersion: '1.0.0',
        changelog: FIRST_ENTRY,
        headRef: 'feat/something',
      }),
    ).toMatch(/delete release-as/);
  });

  it('recognises the unlinked heading release-please writes with no previous tag', () => {
    expect(
      releaseAsProblem({ ...base, manifestVersion: '1.0.0', changelog: '## 1.0.0 (2026-09-26)\n' }),
    ).toMatch(/delete release-as/);
  });

  it('does not mistake a later version for 1.0.0', () => {
    expect(
      releaseAsProblem({ ...base, changelog: '## [1.0.01](x) (2026-09-26)\n## 11.0.0\n' }),
    ).toBeNull();
  });

  it('fails on any pin other than 1.0.0, and on a manifest past 1.0.0', () => {
    expect(releaseAsProblem({ ...base, releaseAs: '2.0.0' })).toMatch(/expected 1\.0\.0/);
    expect(releaseAsProblem({ ...base, manifestVersion: '1.0.1' })).toMatch(/survived/);
  });
});

describe('ci.yml protocol@next job', () => {
  const wf = workflow('ci.yml');
  const jobs = Object.entries(wf.jobs).filter(([, job]) =>
    (job.steps ?? []).some((s) => (s.run ?? '').includes('@fetchproxy/protocol@')),
  );

  it('exists', () => {
    expect(jobs).toHaveLength(1);
  });

  const [, job] = jobs[0] ?? ['', { steps: [] } as Job];
  const run = (job.steps ?? []).map((s) => s.run ?? '').join('\n');

  it('installs the next dist-tag, falling back to latest with a log line', () => {
    expect(run).toContain('dist-tags.next');
    expect(run).toMatch(/latest/);
    expect(run).toMatch(/::notice::|::warning::/);
  });

  it('pins the protocol in every workspace, so none keeps testing the locked version', () => {
    const names = readdirSync(join(ROOT, 'packages'))
      .filter((p) => existsSync(join(ROOT, 'packages', p, 'package.json')))
      .map((p) => JSON.parse(read(`packages/${p}/package.json`)).name as string);
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(run, name).toContain(`-w ${name}`);
  });

  it('runs npm test after the install', () => {
    const steps = job.steps ?? [];
    const install = steps.findIndex((s) => (s.run ?? '').includes('@fetchproxy/protocol@'));
    const test = steps.findIndex((s) => /\bnpm test\b/.test(s.run ?? ''));
    expect(install).toBeGreaterThanOrEqual(0);
    expect(test).toBeGreaterThan(install);
  });
});

/**
 * The TestFlight deploy of the Safari app (plan
 * 2026-10-05-safari-extension-standalone, Task 5). It holds the org's signing
 * certificates on the shared self-hosted Mac and uploads to App Store Connect,
 * so the parts pinned here are the ones whose silent drift would ship from the
 * wrong place, sign with the wrong profile, or leave signing material behind.
 * What it checks before signing is apple/tools/testflight-preflight.ts
 * (tests/apple-testflight-preflight.test.ts).
 */
describe('deploy-safari-app.yml', () => {
  const FILE = 'deploy-safari-app.yml';
  const text = read(join('.github', 'workflows', FILE));
  const wf = parse(text) as Workflow & {
    permissions?: Record<string, string>;
    concurrency?: { group?: string; 'cancel-in-progress'?: boolean };
  };
  interface DeployJob extends Job {
    'runs-on'?: string[];
    environment?: string;
    'timeout-minutes'?: number;
    strategy?: { 'fail-fast'?: boolean; matrix?: { include?: Record<string, string>[] } };
    env?: Record<string, string>;
  }
  const jobs = Object.entries(wf.jobs) as [string, DeployJob][];
  const [, job] = jobs[0] ?? ['', {} as DeployJob];
  const steps = job.steps ?? [];
  const named = (name: string): number => steps.findIndex((s) => s.name === name);
  const runOf = (name: string): string => steps[named(name)]?.run ?? '';
  const matrix = job.strategy?.matrix?.include ?? [];
  /** The workflow with its comments removed: what actually runs. */
  const code = text
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');

  it('runs on a v* tag push or a manual dispatch, never on a PR or a branch push', () => {
    expect(Object.keys(wf.on ?? {}).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(wf.on?.['push']).toEqual({ tags: ['v*'] });
    const dispatch = wf.on?.['workflow_dispatch'] as {
      inputs: Record<string, { type: string; required: boolean }>;
    };
    expect(Object.keys(dispatch.inputs)).toEqual(['build_number']);
    expect(dispatch.inputs['build_number']).toMatchObject({ type: 'string', required: false });
  });

  it('is its own workflow, so an Apple failure never reddens attach-extension', () => {
    const release = workflow('release-please.yml');
    expect(Object.keys(release.jobs)).not.toContain(jobs[0]?.[0]);
    expect(read(join('.github', 'workflows', 'release-please.yml'))).not.toMatch(
      /xcodebuild|TestFlight upload|asc publish/,
    );
  });

  it('reads contents only, and never cancels a deploy half-way', () => {
    expect(wf.permissions).toEqual({ contents: 'read' });
    expect(wf.concurrency?.['cancel-in-progress']).toBe(false);
  });

  it('one job, on the testflight environment and the shared self-hosted Mac', () => {
    expect(jobs).toHaveLength(1);
    expect(job.environment).toBe('testflight');
    expect(job['runs-on']).toEqual(['self-hosted', 'macOS']);
    expect(job['timeout-minutes']).toBeGreaterThan(0);
    expect(job.env?.['DEVELOPER_DIR']).toBe('/Applications/Xcode.app/Contents/Developer');
    expect(code).not.toContain('xcode-select');
  });

  it('builds iOS and macOS, each failing on its own', () => {
    expect(matrix.map((m) => m['platform'])).toEqual(['ios', 'macos']);
    expect(job.strategy?.['fail-fast']).toBe(false);
  });

  it.each([
    {
      platform: 'ios',
      scheme: 'ContextMintBridgeIOS',
      destination: 'generic/platform=iOS',
      profile_type: 'IOS_APP_STORE',
      app_profile_var: 'IOS_APP_PROFILE',
      extension_profile_var: 'IOS_EXTENSION_PROFILE',
      app_profile_name: 'ContextMint Bridge iOS App Store',
      extension_profile_name: 'ContextMint Bridge Extension iOS App Store',
    },
    {
      platform: 'macos',
      scheme: 'ContextMintBridgeMac',
      destination: 'generic/platform=macOS',
      profile_type: 'MAC_APP_STORE',
      app_profile_var: 'MAC_APP_PROFILE',
      extension_profile_var: 'MAC_EXTENSION_PROFILE',
      // Not the plan's "ContextMint Bridge Mac App Store": that profile signs
      // ContextMint for Mac's embedded appex until plan Task 7.
      app_profile_name: 'ContextMint Bridge App Mac App Store',
      extension_profile_name: 'ContextMint Bridge Extension Mac App Store',
    },
  ])('$platform signs with the owner’s profiles, by exact name', (expected) => {
    expect(matrix.find((m) => m['platform'] === expected.platform)).toMatchObject(expected);
    // The variables apple/project.yml reads each target's profile from.
    const project = read('apple/project.yml');
    expect(project).toContain(`PROVISIONING_PROFILE_SPECIFIER: $(${expected.app_profile_var})`);
    expect(project).toContain(
      `PROVISIONING_PROFILE_SPECIFIER: $(${expected.extension_profile_var})`,
    );
  });

  it('refuses a commit that is not on main before anything is checked out', () => {
    const checkout = steps.findIndex((s) => (s.uses ?? '').startsWith('actions/checkout@'));
    expect(steps[0]?.name).toBe('Refuse a commit that is not on main');
    expect(steps[0]?.run).toContain('compare/main...$GITHUB_SHA');
    expect(steps[0]?.run).toMatch(/identical\|behind\)/);
    expect(checkout).toBe(1);
  });

  it('never lets Xcode provision on its own, and signs manually', () => {
    expect(code).not.toMatch(/allowProvisioningUpdates/);
    expect(runOf('Archive')).toContain('CODE_SIGN_STYLE=Manual');
    expect(runOf('Archive')).toContain('CODE_SIGNING_ALLOWED=YES');
    // One profile per target, through the project's variables.
    expect(runOf('Archive')).not.toContain('PROVISIONING_PROFILE_SPECIFIER');
    expect(runOf('Export')).toContain('<string>manual</string>');
  });

  it('checks every prerequisite before a certificate reaches the runner', () => {
    const order = [
      'Resolve version and build number',
      'Check the App Store prerequisites',
      'Import signing certificates',
      'Download + install the App Store provisioning profiles',
      'Check the signing identities and profiles',
      'Archive',
      'The archive carries one version and the icon',
      'Export',
      'Upload to TestFlight via asc',
      'Submit for App Review',
    ].map(named);
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(runOf('Resolve version and build number')).toContain('testflight-preflight.ts tag');
    expect(runOf('Check the App Store prerequisites')).toContain('testflight-preflight.ts account');
    expect(runOf('Check the signing identities and profiles')).toContain(
      'testflight-preflight.ts signing',
    );
    expect(runOf('The archive carries one version and the icon')).toContain(
      'testflight-preflight.ts archive',
    );
  });

  it('installs the workspaces without lifecycle scripts', () => {
    expect(runOf('Install the workspaces').trim()).toBe('npm ci --ignore-scripts');
  });

  it('uploads no artifact, and submits for App Review only after the TestFlight upload', () => {
    expect(steps.some((s) => (s.uses ?? '').startsWith('actions/upload-artifact'))).toBe(false);
    const submit = named('Submit for App Review');
    expect(submit).toBeGreaterThan(named('Upload to TestFlight via asc'));
    // The only step that talks to App Review.
    const probe = named("Verify the runner's Homebrew asc");
    for (const [i, s] of steps.entries()) {
      if (i !== submit && i !== probe) expect(s.run ?? '', s.name).not.toMatch(/review submit|versions (create|update)|localizations update/);
    }
    expect(runOf('Submit for App Review')).toContain('tools/app-review.ts plan');
    expect(steps[submit]?.env?.['APP_REVIEW_SUBMIT']).toBe('${{ vars.APP_REVIEW_SUBMIT }}');
  });

  it('never cancels, releases or deletes anything, or changes an existing version’s release type', () => {
    expect(code).not.toMatch(
      /submissions-cancel|submissions-update|--canceled|versions release|versions delete|items-remove|--submit(?=\s|$)|asc submit/m,
    );
    const run = runOf('Submit for App Review');
    expect(run).not.toMatch(/versions update[^\n]*--release-type/);
    // A version this job CREATES is MANUAL, so the owner releases it by hand.
    expect(run).toMatch(/versions create[^\n]*--release-type MANUAL/);
  });

  it('probes every asc subcommand and flag the workflow uses, before using any', () => {
    const probe = runOf("Verify the runner's Homebrew asc");
    const specs = new Map(
      [...probe.matchAll(/^\s*"([a-z -]+)\|([^"]*)"/gm)].map((m) => [
        m[1] ?? '',
        new Set((m[2] ?? '').split(/\s+/).filter(Boolean)),
      ]),
    );
    expect(specs.size).toBeGreaterThan(0);
    const joined = code.replace(/\\\n\s*/g, ' ');
    const invocations = [...joined.matchAll(/(?:^|[\s($])asc ([a-z][a-z -]*?)(?= --| "|$)([^\n|)]*)/gm)];
    expect(invocations.length).toBeGreaterThan(5);
    for (const m of invocations) {
      const words = (m[1] ?? '').trim();
      const key = [...specs.keys()].find((k) => words === k);
      expect(key, `asc ${words} is not in the probe`).toBeDefined();
      for (const flag of (m[2] ?? '').match(/--[a-z][a-z-]*/g) ?? []) {
        expect(specs.get(key ?? '')?.has(flag), `asc ${words} ${flag} is not in the probe`).toBe(true);
      }
    }
  });

  it('lets the submission wait for the build, inside the job timeout', () => {
    const run = runOf('Submit for App Review');
    expect(run).toMatch(/review submit[^\n]*--wait/);
    expect(job['timeout-minutes']).toBeGreaterThanOrEqual(90);
  });

  describe('Submit for App Review (executed against a fake asc)', () => {
    let dir: string;
    let bin: string;
    const apple = (): string => join(dir, 'apple');
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'deploy-review-'));
      bin = join(dir, 'bin');
      mkdirSync(bin);
      mkdirSync(join(apple(), 'tools'), { recursive: true });
      mkdirSync(join(apple(), 'build'));
      mkdirSync(join(dir, 'tmp'));
      writeFileSync(
        join(apple(), 'tools', 'app-review.ts'),
        readFileSync(join(ROOT, 'apple', 'tools', 'app-review.ts')),
      );
      writeFileSync(
        join(dir, 'CHANGELOG.md'),
        '# Changelog\n\n## [1.9.0](https://x/compare/v1.8.0...v1.9.0) (2026-11-20)\n\n\n### Features\n\n* **extension-core:** a new thing ([#130](https://x/issues/130)) ([abc1234](https://x/commit/abc1234))\n\n## 1.8.0 (2026-11-07)\n\n* old\n',
      );
      writeFileSync(join(apple(), 'build', 'publish.json'), JSON.stringify({ publish: { buildId: 'BUILD-9' } }));
      writeFileSync(join(dir, 'build.json'), JSON.stringify({ data: { id: 'BUILD-9' } }));
      writeFileSync(
        join(dir, 'localizations.json'),
        JSON.stringify({
          data: [
            { id: 'L-en', attributes: { locale: 'en-US', whatsNew: null } },
            { id: 'L-ja', attributes: { locale: 'ja', whatsNew: null } },
          ],
        }),
      );
      // App Store Connect in miniature: what each read returns, and a log of
      // every call, arguments joined with spaces, newlines shown as a literal
      // \\n. ASCII on purpose: GNU tr (CI's Linux runner) maps bytes, not
      // characters, so a multi-byte marker came out as a broken byte there
      // while passing on macOS.
      writeFileSync(
        join(bin, 'asc'),
        `#!/usr/bin/env bash
set -euo pipefail
R=${JSON.stringify(dir)}
printf '%s' "$*" | awk 'BEGIN { ORS = "" } NR > 1 { print "\\\\n" } { print }' >> "$R/asc.log"; echo >> "$R/asc.log"
case "$1 $2" in
  "builds info") cat "$R/build.json" ;;
  "versions list") cat "$R/versions.json" ;;
  "versions create") echo '{"data":{"id":"NEW"}}' ;;
  "versions update") echo '{"data":{"id":"updated"}}' ;;
  "localizations list") cat "$R/localizations.json" ;;
  "localizations update") echo '{"data":{}}' ;;
  "review submit") echo '{"submissionId":"S1"}' ;;
  *) echo "fake asc: unexpected $*" >&2; exit 2 ;;
esac
`,
      );
      chmodSync(join(bin, 'asc'), 0o755);
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const v = (id: string, versionString: string, state: string) => ({
      id,
      attributes: { versionString, platform: 'MAC_OS', appVersionState: state, createdDate: `2026-${id}` },
    });
    const versionsAre = (...rows: object[]): void =>
      writeFileSync(join(dir, 'versions.json'), JSON.stringify({ data: rows }));
    const log = (): string[] =>
      existsSync(join(dir, 'asc.log'))
        ? readFileSync(join(dir, 'asc.log'), 'utf8').split('\n').filter(Boolean)
        : [];
    const mutations = (): string[] =>
      log().filter((l) => !/^(builds info|versions list|localizations list) /.test(l));
    const submitRun = (env: Record<string, string> = {}) =>
      runStep(runOf('Submit for App Review'), {
        cwd: apple(),
        bin,
        env: {
          APP_ID: '6819349214',
          ASC_PLATFORM: 'MAC_OS',
          LABEL: 'macOS',
          BUILD_NUMBER: '4203',
          MARKETING_VERSION: '1.9.0',
          APP_REVIEW_SUBMIT: '',
          RUNNER_TEMP: join(dir, 'tmp'),
          ...env,
        },
      });
    const SUBMIT = (versionId: string): string =>
      `review submit --app 6819349214 --version-id ${versionId} --build-id BUILD-9 --platform MAC_OS --wait --timeout 20m --confirm --output json`;

    it('resolves this run’s exact build, by version, build number and platform', () => {
      versionsAre(v('11-01', '1.9.0', 'PREPARE_FOR_SUBMISSION'));
      const r = submitRun();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(log()[0]).toBe(
        'builds info --app 6819349214 --build-number 4203 --platform MAC_OS --version 1.9.0 --output json',
      );
      expect(log()[1]).toBe('versions list --app 6819349214 --platform MAC_OS --paginate --output json');
    });

    it('renames the editable version, fills What’s New from the changelog (English only), and submits', () => {
      versionsAre(v('11-01', '1.8.0', 'PREPARE_FOR_SUBMISSION'), v('10-01', '1.7.4', 'READY_FOR_DISTRIBUTION'));
      const r = submitRun();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(mutations()).toEqual([
        'versions update --version-id 11-01 --version 1.9.0 --output json',
        'localizations update --id L-en --whats-new Features\\n- extension-core: a new thing --output json',
        SUBMIT('11-01'),
      ]);
      expect(log()).toContain('localizations list --version 11-01 --output json');
      expect(r.stdout).toMatch(/^::notice::.*ja/m);
      expect(r.stdout).toMatch(/^::notice::macOS 1\.9\.0 \(build 4203\) submitted for App Review/m);
    });

    it('creates the version when none is editable: MANUAL, the live version’s metadata, no old What’s New', () => {
      versionsAre(v('11-01', '1.8.0', 'READY_FOR_DISTRIBUTION'));
      const r = submitRun();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(mutations()).toEqual([
        'versions create --app 6819349214 --version 1.9.0 --platform MAC_OS --release-type MANUAL --copy-metadata-from 1.8.0 --copy-fields description,keywords,marketingUrl,promotionalText,supportUrl --output json',
        'localizations update --id L-en --whats-new Features\\n- extension-core: a new thing --output json',
        SUBMIT('NEW'),
      ]);
    });

    it('leaves What’s New alone on a first release (App Store Connect takes none)', () => {
      versionsAre(v('11-01', '1.9.0', 'PREPARE_FOR_SUBMISSION'));
      const r = submitRun();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(mutations()).toEqual([SUBMIT('11-01')]);
      expect(r.stdout).toMatch(/^::notice::.*never been released/m);
    });

    it('does not rewrite What’s New that already says the same', () => {
      versionsAre(v('11-01', '1.9.0', 'PREPARE_FOR_SUBMISSION'), v('10-01', '1.8.0', 'READY_FOR_DISTRIBUTION'));
      writeFileSync(
        join(dir, 'localizations.json'),
        JSON.stringify({ data: [{ id: 'L-en', attributes: { locale: 'en-US', whatsNew: 'Features\n- extension-core: a new thing' } }] }),
      );
      const r = submitRun();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(mutations()).toEqual([SUBMIT('11-01')]);
    });

    it.each(['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_DEVELOPER_RELEASE'])(
      'is a read-only no-op when 1.9.0 is already %s',
      (state) => {
        versionsAre(v('11-01', '1.9.0', state));
        const r = submitRun();
        expect(r.status, r.stdout + r.stderr).toBe(0);
        expect(r.stdout).toMatch(/^::notice::/m);
        expect(mutations()).toEqual([]);
      },
    );

    it('warns, and changes nothing, when an older version is still in review', () => {
      versionsAre(v('11-01', '1.8.0', 'WAITING_FOR_REVIEW'));
      const r = submitRun();
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout).toMatch(/^::warning::macOS 1\.9\.0 was not submitted.*1\.8\.0 is WAITING_FOR_REVIEW/m);
      expect(mutations()).toEqual([]);
    });

    it('APP_REVIEW_SUBMIT=false turns it off before any App Store Connect call', () => {
      const r = submitRun({ APP_REVIEW_SUBMIT: 'false' });
      expect(r.status).toBe(0);
      expect(r.stdout).toMatch(/^::notice::.*APP_REVIEW_SUBMIT=false/m);
      expect(log()).toEqual([]);
    });

    it('refuses a build App Store Connect does not report for this version and number', () => {
      writeFileSync(join(dir, 'build.json'), JSON.stringify({ data: null }));
      versionsAre(v('11-01', '1.9.0', 'PREPARE_FOR_SUBMISSION'));
      const r = submitRun();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*build 4203/m);
      expect(mutations()).toEqual([]);
    });

    it('refuses when that build is not the one this run uploaded', () => {
      writeFileSync(join(dir, 'build.json'), JSON.stringify({ data: { id: 'SOMEONE-ELSES' } }));
      versionsAre(v('11-01', '1.9.0', 'PREPARE_FOR_SUBMISSION'));
      const r = submitRun();
      expect(r.status).not.toBe(0);
      expect(r.stdout).toMatch(/^::error::.*SOMEONE-ELSES.*BUILD-9/m);
      expect(mutations()).toEqual([]);
    });
  });

  it('always destroys the signing material and build products, last', () => {
    const last = steps.at(-1);
    expect(last?.if).toBe('always()');
    for (const needle of [
      'security delete-keychain "$KEYCHAIN_PATH"',
      'installed-profiles.txt',
      '"$RUNNER_TEMP/private_keys"',
      '"$RUNNER_TEMP/dd"',
      '"$WORKSPACE_APPLE/build"',
    ]) {
      expect(last?.run, needle).toContain(needle);
    }
  });

  it('numbers the build with the fleet apple-build-number action, the dispatch override passed through', () => {
    const i = steps.findIndex(
      (s) => s.uses === 'chrischall/workflows/.github/actions/apple-build-number@main',
    );
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(named('Resolve version and build number'));
    const action = steps[i];
    // run_number*100 + run_attempt, or the digits a dispatch gave.
    expect(action?.with).toEqual({ 'build-number': '${{ inputs.build_number }}' });
    const ver = steps[named('Resolve version and build number')];
    expect(ver?.env?.['BUILD']).toBe(`\${{ steps.${action?.id}.outputs.build }}`);
    // One place computes it: the step only passes it on.
    expect(ver?.run).not.toMatch(/RUN_NUMBER|RUN_ATTEMPT|BUILD_IN/);
  });

  it('uploads through the fleet asc-upload action, to every beta group the app has', () => {
    const resolveAt = named('Resolve the TestFlight upload');
    const uploadAt = named('Upload to TestFlight via asc');
    const keepAt = named('Keep the upload result');
    expect(named('Export')).toBeLessThan(resolveAt);
    expect(resolveAt).toBeLessThan(uploadAt);
    expect(uploadAt).toBeLessThan(keepAt);
    expect(keepAt).toBeLessThan(named('Submit for App Review'));
    const resolve = steps[resolveAt];
    const upload = steps[uploadAt];
    expect(upload?.uses).toBe('chrischall/workflows/.github/actions/asc-upload@main');
    const out = (name: string): string => `\${{ steps.${resolve?.id}.outputs.${name} }}`;
    // A .pkg is told its platform, version and build; an .ipa says its own.
    const macOnly = (value: string): string => `\${{ matrix.platform == 'macos' && ${value} || '' }}`;
    expect(upload?.with).toEqual({
      'app-id': '${{ steps.pre.outputs.app_id }}',
      ipa: out('ipa'),
      pkg: out('pkg'),
      // Resolved here, every group: the action's `internal` would skip
      // external groups this workflow has always attached.
      group: out('groups'),
      platform: macOnly('matrix.asc_platform'),
      version: macOnly('steps.ver.outputs.marketing'),
      'build-number': macOnly('steps.ver.outputs.build'),
      wait: 'true',
    });
    expect(code).not.toMatch(/asc publish testflight/);
    // Submit for App Review and the Summary read the result where they always did.
    const keep = steps[keepAt];
    expect(keep?.env?.['RESULT']).toBe(`\${{ steps.${upload?.id}.outputs.result-json }}`);
    expect(keep?.run).toContain('build/publish.json');
  });

  describe('Resolve the TestFlight upload (executed against a fake asc)', () => {
    let dir: string;
    let bin: string;
    beforeEach(() => {
      // Resolved: $PWD names the real path (macOS's /var is /private/var).
      dir = realpathSync(mkdtempSync(join(tmpdir(), 'deploy-upload-')));
      bin = join(dir, 'bin');
      mkdirSync(bin);
      mkdirSync(join(dir, 'build', 'export'), { recursive: true });
      writeFileSync(join(dir, 'out'), '');
      writeFileSync(
        join(bin, 'asc'),
        `#!/usr/bin/env bash
set -euo pipefail
echo "$*" >> ${JSON.stringify(join(dir, 'asc.log'))}
cat ${JSON.stringify(join(dir, 'groups.json'))}
`,
      );
      chmodSync(join(bin, 'asc'), 0o755);
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const groupsAre = (json: object): void =>
      writeFileSync(join(dir, 'groups.json'), JSON.stringify(json));
    const run = (platform: string) =>
      runStep(runOf('Resolve the TestFlight upload'), {
        cwd: dir,
        bin,
        env: {
          GITHUB_OUTPUT: join(dir, 'out'),
          APP_ID: '6819349214',
          APP_BUNDLE_ID: 'app.nullnet.contextmint.bridge',
          PLATFORM: platform,
          EXPORT_PATH: 'build/export',
        },
      });
    const outputs = (): string => readFileSync(join(dir, 'out'), 'utf8');

    it('names the .ipa by absolute path and every beta group, internal or external', () => {
      writeFileSync(join(dir, 'build', 'export', 'ContextMint Bridge.ipa'), '');
      groupsAre({ data: [{ id: 'G-int' }, { id: 'G-ext' }] });
      const r = run('ios');
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(readFileSync(join(dir, 'asc.log'), 'utf8')).toBe(
        'testflight groups list --app 6819349214 --output json\n',
      );
      expect(outputs()).toBe(
        `ipa=${join(dir, 'build', 'export', 'ContextMint Bridge.ipa')}\ngroups=G-int,G-ext\n`,
      );
    });

    it('names the .pkg on macOS, and uploads without testers when the app has no group', () => {
      writeFileSync(join(dir, 'build', 'export', 'ContextMint Bridge.pkg'), '');
      groupsAre({ data: [] });
      const r = run('macos');
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout).toMatch(/^::warning::No TestFlight beta groups/m);
      expect(outputs()).toBe(`pkg=${join(dir, 'build', 'export', 'ContextMint Bridge.pkg')}\ngroups=\n`);
    });

    it('refuses an export without exactly one artifact', () => {
      groupsAre({ data: [] });
      const r = run('ios');
      expect(r.status).not.toBe(0);
      expect(outputs()).toBe('');
    });
  });

  describe('Resolve version and build number (executed)', () => {
    let dir: string;
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'deploy-ver-'));
      mkdirSync(join(dir, 'tools'));
      writeFileSync(
        join(dir, 'tools', 'testflight-preflight.ts'),
        readFileSync(join(ROOT, 'apple', 'tools', 'testflight-preflight.ts')),
      );
      writeFileSync(
        join(dir, 'project.yml'),
        'settings:\n  base:\n    MARKETING_VERSION: "1.6.0" # x-release-please-version\n',
      );
      writeFileSync(join(dir, 'out'), '');
    });
    afterEach(() => rmSync(dir, { recursive: true, force: true }));

    const run = (env: Record<string, string>) =>
      runStep(runOf('Resolve version and build number'), {
        cwd: dir,
        env: {
          GITHUB_OUTPUT: join(dir, 'out'),
          GITHUB_REF_TYPE: 'tag',
          GITHUB_REF_NAME: 'v1.6.0',
          EVENT: 'push',
          // What the fleet's apple-build-number action resolved.
          BUILD: '4203',
          PLATFORM: 'ios',
          ...env,
        },
      });
    const outputs = (): string => readFileSync(join(dir, 'out'), 'utf8');

    it('passes on the build number the fleet action resolved', () => {
      const r = run({});
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(outputs()).toBe('marketing=1.6.0\nbuild=4203\n');
    });

    it('refuses to go on without a build number, writing no outputs', () => {
      const r = run({ BUILD: '' });
      expect(r.status).not.toBe(0);
      expect(outputs()).toBe('');
    });

    it('refuses a tag that is not v + MARKETING_VERSION, writing no outputs', () => {
      const r = run({ GITHUB_REF_NAME: 'v1.7.0' });
      expect(r.status).not.toBe(0);
      expect(r.stdout).toContain('::error::The tag v1.7.0 is not v1.6.0');
      expect(outputs()).toBe('');
    });
  });
});
