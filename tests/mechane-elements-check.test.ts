import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, test } from 'node:test';
import type { TestContext } from 'node:test';
import { pathToFileURL } from 'node:url';
import { checkElementsPaths } from '../bin/mechane-elements-check.mjs';
import type { CheckOptions, CheckReport } from '../bin/mechane-elements-check.mjs';

const DIST_CHECK_BINARY = resolve(import.meta.dirname, '..', 'dist', 'mechane-elements-check.mjs');
const SOURCE_CHECK_URL = pathToFileURL(resolve(import.meta.dirname, '..', 'bin', 'mechane-elements-check.mjs')).href;
const EXIT_SUCCESS = 0;
const EXPECTED_TWO_FINDINGS = 2;
const EXPECTED_TWO_UNSAFE_REFERENCES = 2;
const PASSING_UNSAFE_IMPORTS_COUNT = 2;
const FAILING_UNSAFE_IMPORTS_COUNT = 1;

function checkPathsWithBudget(
  scanPaths: ReadonlyArray<string>,
  options: { readonly cwd: string; readonly unsafeImportsCount: number },
): CheckReport {
  const budgetEntries: ReadonlyArray<readonly [string, number]> = [['maxUnsafe', options.unsafeImportsCount]];
  const rawOptions: CheckOptions = { cwd: options.cwd, ...Object.fromEntries(budgetEntries) };

  return checkElementsPaths(scanPaths, rawOptions);
}

async function createFixtureProject(context: TestContext, files: Readonly<Record<string, string>>): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'mechane-elements-check-test-'));

  context.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  for (const [name, content] of Object.entries(files)) {
    const target = join(directory, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
  }

  return directory;
}

function runCheckCli(
  cwd: string,
  argumentsList: ReadonlyArray<string>,
): { readonly isSuccess: boolean; readonly output: string } {
  const commandArgs = existsSync(DIST_CHECK_BINARY)
    ? [DIST_CHECK_BINARY, ...argumentsList]
    : [
        '--input-type=module',
        '-e',
        `import { runCheckCli } from ${JSON.stringify(SOURCE_CHECK_URL)}; const result = runCheckCli(); process.stdout.write(result.output); process.exitCode = result.ok ? 0 : 1;`,
        '--',
        ...argumentsList,
      ];

  const result = spawnSync('node', commandArgs, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  return { isSuccess: result.status === EXIT_SUCCESS, output: `${result.stdout}${result.stderr}` };
}

await describe('mechane-elements-check AST checker', async () => {
  await test('catches static re-export bypass from @mechane-ai/elements/unsafe', async (context) => {
    const directory = await createFixtureProject(context, {
      'reexport.ts': "export { UnsafeSelect } from '@mechane-ai/elements/unsafe';\n",
    });

    const report = checkElementsPaths(['reexport.ts'], { cwd: directory });

    assert.equal(report.unsafeRefs.length, 1);
    assert.ok(
      report.errors.some((finding) => finding.rule === 'mechane/no-unsafe-import'),
      `Expected mechane/no-unsafe-import, got: ${JSON.stringify(report.errors)}`,
    );
  });

  await test('catches dynamic reason={x} and compound UnsafeDrawer.Root missing reason', async (context) => {
    const directory = await createFixtureProject(context, {
      'unsafe-reasons.tsx': [
        "import { UnsafeDrawer, UnsafePanel } from '@mechane-ai/elements/unsafe';",
        'export function View({ why }: { readonly why: string }) {',
        '  return (',
        '    <div>',
        '      <UnsafePanel reason={why}>Dynamic reason</UnsafePanel>',
        '      <UnsafeDrawer.Root>',
        '        <UnsafeDrawer.Popup>Missing reason on compound root</UnsafeDrawer.Popup>',
        '      </UnsafeDrawer.Root>',
        '      <UnsafeDrawer.Root reason="Explicit custom drawer navigation host">',
        '        <UnsafeDrawer.Popup>Valid static reason</UnsafeDrawer.Popup>',
        '      </UnsafeDrawer.Root>',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['unsafe-reasons.tsx'], { cwd: directory, allowUnsafe: true });
    const reasonErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-unsafe-without-reason');

    assert.equal(
      reasonErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 reason errors, got: ${JSON.stringify(reasonErrors)}`,
    );
    assert.ok(reasonErrors.some((finding) => finding.message.includes('UnsafePanel')));
    assert.ok(reasonErrors.some((finding) => finding.message.includes('UnsafeDrawer.Root')));
  });

  await test('enforces --max-unsafe=<N> budget pass and fail in API and CLI', async (context) => {
    const directory = await createFixtureProject(context, {
      'a.tsx': [
        "import { UnsafePanel } from '@mechane-ai/elements/unsafe';",
        'export const A = () => <UnsafePanel reason="Legacy layout frame pending migration">A</UnsafePanel>;',
      ].join('\n'),
      'b.tsx': "export { UnsafeSelect } from '@mechane-ai/elements/unsafe';\n",
    });

    const passReport = checkPathsWithBudget(['a.tsx', 'b.tsx'], {
      cwd: directory,
      unsafeImportsCount: PASSING_UNSAFE_IMPORTS_COUNT,
    });

    assert.equal(passReport.unsafeRefs.length, EXPECTED_TWO_UNSAFE_REFERENCES);
    assert.equal(passReport.errors.length, 0);

    const failReport = checkPathsWithBudget(['a.tsx', 'b.tsx'], {
      cwd: directory,
      unsafeImportsCount: FAILING_UNSAFE_IMPORTS_COUNT,
    });

    assert.equal(failReport.unsafeRefs.length, EXPECTED_TWO_UNSAFE_REFERENCES);
    assert.equal(
      failReport.errors.filter((finding) => finding.rule === 'mechane/no-unsafe-import').length,
      EXPECTED_TWO_FINDINGS,
    );

    const cliPass = runCheckCli(directory, ['--max-unsafe=2', 'a.tsx', 'b.tsx']);

    assert.equal(cliPass.isSuccess, true, cliPass.output);
    assert.match(cliPass.output, /unsafe imports: 2 \/ max 2/);

    const cliFail = runCheckCli(directory, ['--max-unsafe=1', 'a.tsx', 'b.tsx']);

    assert.equal(cliFail.isSuccess, false);
    assert.match(cliFail.output, /mechane\/no-unsafe-import/);
    assert.match(cliFail.output, /exceeds --max-unsafe=1/);
  });

  await test('catches no-prose-in-table-secondary on secondary: (r) => r.notes', async (context) => {
    const directory = await createFixtureProject(context, {
      'columns.tsx': [
        "import { tableColumns } from '@mechane-ai/elements/collections';",
        'type Row = { readonly id: string; readonly name: string; readonly notes: string };',
        'export const cols = [',
        "  tableColumns.primary<Row>({ id: 'name', label: 'Name', text: (r) => r.name, secondary: (r) => r.notes }),",
        "  tableColumns.primary<Row>({ id: 'clean', label: 'Clean', text: (r) => r.name, secondary: (r) => r.id }),",
        '];',
      ].join('\n'),
    });

    const report = checkElementsPaths(['columns.tsx'], { cwd: directory });
    const proseErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-prose-in-table-secondary');

    assert.equal(proseErrors.length, 1, `Expected 1 prose secondary error, got: ${JSON.stringify(proseErrors)}`);
    assert.match(proseErrors[0]?.message ?? '', /\.notes/);
  });

  await test('catches no-ephemeral-page-fetch when combining useState and useEffect(fetch)', async (context) => {
    const directory = await createFixtureProject(context, {
      'page.tsx': [
        "import { useEffect, useState } from 'react';",
        'export function RunsPage() {',
        '  const [data, setData] = useState<string | null>(null);',
        '  useEffect(() => {',
        "    void fetch('/api/runs').then((r) => r.text()).then(setData);",
        '  }, []);',
        '  return <div>{data}</div>;',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['page.tsx'], { cwd: directory });

    assert.ok(
      report.errors.some((finding) => finding.rule === 'mechane/no-ephemeral-page-fetch'),
      `Expected mechane/no-ephemeral-page-fetch, got: ${JSON.stringify(report.errors)}`,
    );
  });

  await test('catches no-raw-html-controls and no-adhoc-layout-classname', async (context) => {
    const directory = await createFixtureProject(context, {
      'controls.tsx': [
        "import { Stack } from '@mechane-ai/elements';",
        'export function BadControls() {',
        '  return (',
        '    <Stack>',
        '      <div className="max-w-4xl px-6">',
        '        <button type="button">Raw button</button>',
        '        <input type="file" hidden />',
        '      </div>',
        '    </Stack>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['controls.tsx'], { cwd: directory });
    const rawHtmlErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-raw-html-controls');
    const classErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-adhoc-layout-classname');

    assert.equal(
      rawHtmlErrors.length,
      1,
      `Expected 1 raw control error (hidden file input exempt), got: ${JSON.stringify(rawHtmlErrors)}`,
    );
    assert.match(rawHtmlErrors[0]?.message ?? '', /<button>/);
    assert.equal(classErrors.length, 1, `Expected 1 adhoc layout class error, got: ${JSON.stringify(classErrors)}`);
    assert.match(classErrors[0]?.message ?? '', /max-w-4xl px-6/);
  });

  await test('does NOT false-positive no-refresh-button on non-action { label: "Refresh token" } while catching real refresh actions', async (context) => {
    const directory = await createFixtureProject(context, {
      'tokens.tsx': [
        "import { Stack } from '@mechane-ai/elements';",
        "export const credentialRow = { label: 'Refresh token', value: 'tok_123' };",
        'export function CleanView() {',
        '  return <Stack>{credentialRow.label}</Stack>;',
        '}',
      ].join('\n'),
      'bad-refresh.tsx': [
        "import { WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function BadView() {',
        '  return (',
        '    <WorkspacePage',
        '      title="Runs"',
        "      action={{ kind: 'action', label: 'Refresh', onAction: () => undefined }}",
        "      body={{ kind: 'single', surface: <div /> }}",
        '    />',
        '  );',
        '}',
      ].join('\n'),
    });

    const cleanReport = checkElementsPaths(['tokens.tsx'], { cwd: directory });

    assert.equal(
      cleanReport.errors.filter((finding) => finding.rule === 'mechane/no-refresh-button').length,
      0,
      `Unexpected refresh-button error on non-action object: ${JSON.stringify(cleanReport.errors)}`,
    );

    const badReport = checkElementsPaths(['bad-refresh.tsx'], { cwd: directory });

    assert.equal(
      badReport.errors.filter((finding) => finding.rule === 'mechane/no-refresh-button').length,
      1,
      `Expected refresh-button error on action spec, got: ${JSON.stringify(badReport.errors)}`,
    );
  });

  await test('catches no-visible-loading-copy while allowing aria-label and ReadView.label', async (context) => {
    const directory = await createFixtureProject(context, {
      'loading.tsx': [
        "import { Text } from '@mechane-ai/elements';",
        "import { ReadView } from '@mechane-ai/elements/feedback';",
        "import { WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function LoadingAudit({ read }: { readonly read: never }) {',
        '  return (',
        '    <WorkspacePage',
        '      title="Loading…"',
        '      body={{',
        '        kind: "single",',
        '        surface: (',
        '          <div>',
        '            <Text>Checking session…</Text>',
        '            <span aria-label="Loading status">Runs</span>',
        '            <ReadView label="Loading runs" read={read} placeholder={<div />} render={() => <div />} />',
        '          </div>',
        '        ),',
        '      }}',
        '    />',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['loading.tsx'], { cwd: directory });
    const loadingErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-visible-loading-copy');

    assert.equal(
      loadingErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 visible-loading-copy errors (excluding aria-label and ReadView.label), got: ${JSON.stringify(loadingErrors)}`,
    );
  });

  await test('catches no-narrating-ui-copy in caption, detail, description, and EmptyState', async (context) => {
    const directory = await createFixtureProject(context, {
      'narrating.tsx': [
        "import { Metric, MetricGrid } from '@mechane-ai/elements/collections';",
        "import { EmptyState } from '@mechane-ai/elements/feedback';",
        'export function NarratingView() {',
        '  return (',
        '    <div>',
        '      <MetricGrid>',
        '        <Metric label="Latency" value="42ms" detail="Auto-updating every 30s" />',
        '        <Metric label="Throughput" value="120/s" detail="Median over 1h" />',
        '      </MetricGrid>',
        '      <EmptyState title="No runs yet">Click any row to inspect execution details.</EmptyState>',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['narrating.tsx'], { cwd: directory });
    const narratingErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-narrating-ui-copy');

    assert.equal(
      narratingErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 narrating copy errors, got: ${JSON.stringify(narratingErrors)}`,
    );
  });

  await test('catches no-header-badge-soup in toolbar slots while allowing Badge/Status in body', async (context) => {
    const directory = await createFixtureProject(context, {
      'header-badges.tsx': [
        "import { Badge, Status } from '@mechane-ai/elements';",
        "import { WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function HeaderBadgesView() {',
        '  return (',
        '    <WorkspacePage',
        '      title="Runs"',
        '      status={<Status tone="positive">Healthy</Status>}',
        '      actions={<Badge>v2</Badge>}',
        '      body={{ kind: "single", surface: <Status tone="positive">Completed</Status> }}',
        '    />',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['header-badges.tsx'], { cwd: directory });
    const badgeErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-header-badge-soup');

    assert.equal(
      badgeErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 header-badge-soup errors (body Status allowed), got: ${JSON.stringify(badgeErrors)}`,
    );
  });

  await test('catches max-table-columns (>7 non-secondary) and allows secondary overflow columns', async (context) => {
    const directory = await createFixtureProject(context, {
      'tables.tsx': [
        "import { tableColumns } from '@mechane-ai/elements/collections';",
        'type Row = { readonly id: string; readonly name: string; readonly n: number };',
        'export const tooManyColumns = [',
        "  tableColumns.primary<Row>({ id: 'c1', label: 'Model', text: (r) => r.name }),",
        "  tableColumns.number<Row>({ id: 'c2', label: 'A', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c3', label: 'B', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c4', label: 'C', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c5', label: 'D', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c6', label: 'E', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c7', label: 'F', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c8', label: 'G', value: (r) => r.n }),",
        '];',
        'export const withinBudgetColumns = [',
        "  tableColumns.primary<Row>({ id: 'c1', label: 'Model', text: (r) => r.name }),",
        "  tableColumns.number<Row>({ id: 'c2', label: 'A', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c3', label: 'B', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c4', label: 'C', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c5', label: 'D', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c6', label: 'E', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c7', label: 'F', value: (r) => r.n }),",
        "  tableColumns.number<Row>({ id: 'c8', label: 'G', value: (r) => r.n, isSecondary: true }),",
        '];',
      ].join('\n'),
    });

    const report = checkElementsPaths(['tables.tsx'], { cwd: directory });
    const colErrors = report.errors.filter((finding) => finding.rule === 'mechane/max-table-columns');

    assert.equal(colErrors.length, 1, `Expected 1 max-table-columns error, got: ${JSON.stringify(colErrors)}`);
  });

  await test('catches max-metric-grid-items (>5 metrics in one MetricGrid)', async (context) => {
    const directory = await createFixtureProject(context, {
      'metrics.tsx': [
        "import { Metric, MetricGrid } from '@mechane-ai/elements/collections';",
        'export function TooManyMetrics() {',
        '  return (',
        '    <MetricGrid>',
        '      <Metric label="A" value="1" />',
        '      <Metric label="B" value="2" />',
        '      <Metric label="C" value="3" />',
        '      <Metric label="D" value="4" />',
        '      <Metric label="E" value="5" />',
        '      <Metric label="F" value="6" />',
        '    </MetricGrid>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['metrics.tsx'], { cwd: directory });
    const metricErrors = report.errors.filter((finding) => finding.rule === 'mechane/max-metric-grid-items');

    assert.equal(
      metricErrors.length,
      1,
      `Expected 1 max-metric-grid-items error, got: ${JSON.stringify(metricErrors)}`,
    );
  });

  await test('catches concise-ui-labels on bloated tab, nav, column, metric detail, and EmptyState body', async (context) => {
    const directory = await createFixtureProject(context, {
      'labels.tsx': [
        "import { Metric, MetricGrid, tableColumns } from '@mechane-ai/elements/collections';",
        "import { EmptyState } from '@mechane-ai/elements/feedback';",
        "import { NavigationLink, WorkspacePage } from '@mechane-ai/elements/layout';",
        'type Row = { readonly id: string; readonly name: string };',
        'export const cols = [',
        "  tableColumns.primary<Row>({ id: 'name', label: 'Primary Evaluation Benchmark Model Name', text: (r) => r.name }),",
        '];',
        'export function BloatedLabels() {',
        '  return (',
        '    <div>',
        '      <NavigationLink href="/evals">Comprehensive Evaluation Leaderboard Results</NavigationLink>',
        '      <WorkspacePage',
        '        title="Evals"',
        '        body={{',
        '          kind: "tabs",',
        '          label: "Views",',
        '          tabs: [',
        '            { id: "a", label: "Detailed Benchmark Performance Breakdown Across Regions", content: { kind: "single", surface: <div /> } },',
        '            { id: "b", label: "Runs", content: { kind: "single", surface: <div /> } },',
        '          ],',
        '        }}',
        '      />',
        '      <MetricGrid>',
        '        <Metric label="Score" value="94%" detail="This metric detail line is deliberately much longer than forty-eight characters." />',
        '      </MetricGrid>',
        '      <EmptyState title="No benchmarks">',
        '        This empty state body paragraph is deliberately padded past one hundred and sixty characters so that the concise UI labels rule catches overly verbose instructional essays inside empty state surfaces.',
        '      </EmptyState>',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['labels.tsx'], { cwd: directory });
    const conciseErrors = report.errors.filter((finding) => finding.rule === 'mechane/concise-ui-labels');
    const EXPECTED_FIVE_CONCISE_FINDINGS = 5;

    assert.equal(
      conciseErrors.length,
      EXPECTED_FIVE_CONCISE_FINDINGS,
      `Expected 5 concise-ui-labels errors, got: ${JSON.stringify(conciseErrors)}`,
    );
  });

  await test('catches no-single-icon-rail on NavigationRail with <= 1 static link while allowing >= 2 or spreads', async (context) => {
    const directory = await createFixtureProject(context, {
      'rail.tsx': [
        "import { NavigationRail } from '@mechane-ai/elements/layout';",
        'const dynamicLinks = [{ label: "A", href: "/a", icon: null }, { label: "B", href: "/b", icon: null }];',
        'export function RailViews() {',
        '  return (',
        '    <div>',
        '      <NavigationRail label="Areas" links={[{ label: "Home", href: "/", icon: null }]} />',
        '      <NavigationRail label="Empty" links={[]} />',
        '      <NavigationRail label="Valid" links={[{ label: "Runs", href: "/runs", icon: null }, { label: "Models", href: "/models", icon: null }]} />',
        '      <NavigationRail label="Spread" links={[...dynamicLinks]} />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['rail.tsx'], { cwd: directory });
    const railErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-single-icon-rail');

    assert.equal(
      railErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 no-single-icon-rail errors, got: ${JSON.stringify(railErrors)}`,
    );
  });

  await test('catches no-raw-json-tab in WorkspacePage tabs and RecordPage.View items', async (context) => {
    const directory = await createFixtureProject(context, {
      'json-tabs.tsx': [
        "import { RecordPage, WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function JsonTabs() {',
        '  return (',
        '    <div>',
        '      <WorkspacePage',
        '        title="Runs"',
        '        body={{',
        '          kind: "tabs",',
        '          label: "Views",',
        '          tabs: [',
        '            { id: "summary", label: "Summary", content: { kind: "single", surface: <div /> } },',
        '            { id: "json", label: "Raw JSON", content: { kind: "single", surface: <div /> } },',
        '          ],',
        '        }}',
        '      />',
        '      <RecordPage.View',
        '        backLabel="Runs"',
        '        backHref="/runs"',
        '        title="Run 42"',
        '        body={{',
        '          kind: "tabs",',
        '          label: "Sections",',
        '          items: [',
        '            { id: "details", label: "Details", content: <div /> },',
        '            { id: "raw", label: "JSON", content: <div /> },',
        '          ],',
        '        }}',
        '      />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['json-tabs.tsx'], { cwd: directory });
    const jsonErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-raw-json-tab');

    assert.equal(
      jsonErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 no-raw-json-tab errors, got: ${JSON.stringify(jsonErrors)}`,
    );
  });

  await test('catches template-literal bypass on no-visible-loading-copy including Initializing', async (context) => {
    const directory = await createFixtureProject(context, {
      'template-loading.tsx': [
        "import { Muted, Text } from '@mechane-ai/elements';",
        "import { WorkspacePage } from '@mechane-ai/elements/layout';",
        'export function TemplateLoading({ scope }: { readonly scope: string }) {',
        '  return (',
        '    <WorkspacePage',
        '      title={`Loading ${scope}…`}',
        '      body={{',
        '        kind: "single",',
        '        surface: (',
        '          <div>',
        '            <Text>{`Initializing ${scope}`}</Text>',
        '            <Muted>{`Fetching ${scope} runs`}</Muted>',
        '            <Text>{`${scope} overview`}</Text>',
        '            <span aria-label={`Loading ${scope}`}>Runs</span>',
        '          </div>',
        '        ),',
        '      }}',
        '    />',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['template-loading.tsx'], { cwd: directory });
    const loadingErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-visible-loading-copy');
    const EXPECTED_THREE_LOADING_FINDINGS = 3;

    assert.equal(
      loadingErrors.length,
      EXPECTED_THREE_LOADING_FINDINGS,
      `Expected 3 template-literal loading errors, got: ${JSON.stringify(loadingErrors)}`,
    );
  });

  await test('catches no-narrating-ui-copy inside Muted, Text, and p children', async (context) => {
    const directory = await createFixtureProject(context, {
      'narrating-text.tsx': [
        "import { Muted, Text } from '@mechane-ai/elements';",
        'export function NarratingText() {',
        '  return (',
        '    <div>',
        '      <Muted>Click any row to open full trace details.</Muted>',
        '      <Text>Use the filters above to narrow runs.</Text>',
        '      <p>Updates automatically every 30s.</p>',
        '      <Muted>Median over last 24h.</Muted>',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['narrating-text.tsx'], { cwd: directory });
    const narratingErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-narrating-ui-copy');
    const EXPECTED_THREE_NARRATING_FINDINGS = 3;

    assert.equal(
      narratingErrors.length,
      EXPECTED_THREE_NARRATING_FINDINGS,
      `Expected 3 narrating errors across Muted, Text, and p, got: ${JSON.stringify(narratingErrors)}`,
    );
  });

  await test('catches concise-ui-labels on SidebarBrand and SidebarSwitcher including hash/UUID subtitles', async (context) => {
    const directory = await createFixtureProject(context, {
      'sidebar-labels.tsx': [
        "import { SidebarBrand, SidebarSwitcher } from '@mechane-ai/elements/layout';",
        'export function SidebarLabels() {',
        '  return (',
        '    <div>',
        '      <SidebarBrand title="Enterprise Observability Platform Console" subtitle="a1b2c3d4" />',
        '      <SidebarBrand title="Arena" subtitle="550e8400-e29b-41d4-a716-446655440000" />',
        '      <SidebarBrand title="Arena" subtitle="Production" />',
        '      <SidebarSwitcher',
        '        label="Switch workspace"',
        '        eyebrow="Long Unnecessary Workspace Eyebrow Label"',
        '        title="Primary Evaluation Production Environment"',
        '        value="a"',
        '        options={[{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }]}',
        '        onSelect={() => undefined}',
        '      />',
        '    </div>',
        '  );',
        '}',
      ].join('\n'),
    });

    const report = checkElementsPaths(['sidebar-labels.tsx'], { cwd: directory });
    const conciseErrors = report.errors.filter((finding) => finding.rule === 'mechane/concise-ui-labels');
    const closedBodyErrors = report.errors.filter((finding) => finding.rule === 'mechane/closed-page-body');
    const EXPECTED_FOUR_SIDEBAR_FINDINGS = 4;

    assert.equal(
      conciseErrors.length,
      EXPECTED_FOUR_SIDEBAR_FINDINGS,
      `Expected 4 concise-ui-labels errors (title >28, hex subtitle, uuid subtitle, switcher title >28; eyebrow is owned by closed-page-body), got: ${JSON.stringify(conciseErrors)}`,
    );
    assert.equal(
      closedBodyErrors.length,
      1,
      `Expected SidebarSwitcher.eyebrow to report closed-page-body once without double-firing concise-ui-labels, got: ${JSON.stringify(closedBodyErrors)}`,
    );
  });

  await test('catches prefer-metric-column on numeric ratio/percent/unit tableColumns.text while allowing text templates', async (context) => {
    const directory = await createFixtureProject(context, {
      'metric-cols.tsx': [
        "import { tableColumns } from '@mechane-ai/elements/collections';",
        'type Row = {',
        '  readonly id: string;',
        '  readonly passed: number;',
        '  readonly total: number;',
        '  readonly rate: number;',
        '  readonly latency: number;',
        '  readonly org: string;',
        '  readonly repo: string;',
        '};',
        'export const columns = [',
        "  tableColumns.text<Row>({ id: 'ratio', label: 'Pass', text: (r) => `${r.passed} / ${r.total}` }),",
        "  tableColumns.text<Row>({ id: 'pct', label: 'Rate', text: (r) => `${r.rate}%` }),",
        "  tableColumns.text<Row>({ id: 'lat', label: 'Latency', text: (r) => (r.latency > 0 ? `${r.latency}ms` : '—') }),",
        "  tableColumns.text<Row>({ id: 'slug', label: 'Repo', text: (r) => `${r.org}/${r.repo}` }),",
        "  tableColumns.metric<Row>({ id: 'ok', label: 'Score', value: (r) => `${r.passed} / ${r.total}` }),",
        '];',
      ].join('\n'),
    });

    const report = checkElementsPaths(['metric-cols.tsx'], { cwd: directory });
    const metricErrors = report.errors.filter((finding) => finding.rule === 'mechane/prefer-metric-column');
    const EXPECTED_THREE_METRIC_FINDINGS = 3;

    assert.equal(
      metricErrors.length,
      EXPECTED_THREE_METRIC_FINDINGS,
      `Expected 3 prefer-metric-column errors (ratio, %, ms; ignoring org/repo and tableColumns.metric), got: ${JSON.stringify(metricErrors)}`,
    );
  });

  await test('flags raw fetch() anywhere in pages/ or components/ while exempting data/api/store/sdk/tests and emits Fix: on every rule', async (context) => {
    const directory = await createFixtureProject(context, {
      'src/pages/runs.tsx': [
        "import { Button } from '@mechane-ai/elements';",
        'export function RunsPage() {',
        "  async function onArchive() { await fetch('/api/runs/1', { method: 'POST' }); }",
        '  return <Button onClick={() => void onArchive()}>Archive</Button>;',
        '}',
      ].join('\n'),
      'src/components/action-bar.tsx': [
        "import { MutationButton } from '@mechane-ai/elements';",
        'export function ActionBar() {',
        '  return <MutationButton label="Refresh" onRun={async () => { await globalThis.fetch(\'/api/x\'); }} />;',
        '}',
      ].join('\n'),
      'src/api/client.ts': "export async function fetchRuns() { return fetch('/api/runs'); }\n",
      'src/data/runs-store.ts': "export async function loadRuns() { return fetch('/api/runs'); }\n",
      'src/stores/app.ts': "export async function syncApp() { return fetch('/api/app'); }\n",
      'src/pages/runs.test.tsx': "export async function mockFetch() { return fetch('/api/runs'); }\n",
    });

    const report = checkElementsPaths(['src'], { cwd: directory });
    const fetchErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-ephemeral-page-fetch');
    const refreshErrors = report.errors.filter((finding) => finding.rule === 'mechane/no-refresh-button');

    assert.equal(
      fetchErrors.length,
      EXPECTED_TWO_FINDINGS,
      `Expected 2 raw fetch errors (pages/ and components/ only), got: ${JSON.stringify(fetchErrors)}`,
    );
    assert.ok(fetchErrors.some((finding) => finding.file.endsWith('src/pages/runs.tsx')));
    assert.ok(fetchErrors.some((finding) => finding.file.endsWith('src/components/action-bar.tsx')));
    assert.equal(
      refreshErrors.length,
      1,
      `Expected MutationButton Refresh error, got: ${JSON.stringify(refreshErrors)}`,
    );

    for (const finding of report.errors) {
      assert.match(finding.message, /Fix:/, `Expected Fix: guidance on ${finding.rule}: ${finding.message}`);
    }
  });
});
