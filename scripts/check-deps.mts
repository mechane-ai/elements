import { cruise, format, type IConfiguration } from 'dependency-cruiser';
import assert from 'node:assert/strict';
import { globSync } from 'node:fs';
import { createRequire } from 'node:module';

const { options, ...ruleSet } = createRequire(import.meta.url)('../.dependency-cruiser.cjs') as IConfiguration;
const { output } = await cruise(['packages'], { ...options, ruleSet, validate: true });
assert(typeof output !== 'string');

// Without a compatible parser dependency-cruiser can report success for an empty graph.
const sources = globSync('packages/**/*.{ts,tsx,mts,cts}');
const covered = new Set(output.modules.map(({ source }) => source));
assert(sources.length && output.summary.totalDependenciesCruised, 'Expected a nonempty package dependency graph');
for (const source of sources) assert(covered.has(source), `Dependency scan missed ${source}`);

const report = await format(output, { outputType: 'err' });
console.log(report.output);
process.exitCode = report.exitCode;
