/**
 * Slim elements family layering & cycle rules.
 * Mirrors the 16-family dependency DAG without a code-generating meta-framework.
 */
const MODULES = [
  { name: 'foundations', dependencies: [] },
  { name: 'overlays', dependencies: ['foundations'] },
  { name: 'core', dependencies: ['foundations', 'overlays'] },
  { name: 'forms', dependencies: ['foundations', 'core', 'overlays'] },
  { name: 'feedback', dependencies: ['foundations', 'core', 'overlays'] },
  { name: 'navigation', dependencies: ['foundations', 'core', 'forms', 'overlays'] },
  { name: 'layout', dependencies: ['foundations', 'core', 'overlays', 'navigation', 'feedback'] },
  { name: 'collections', dependencies: ['foundations', 'core', 'forms', 'overlays', 'feedback', 'layout', 'content'] },
  { name: 'content', dependencies: ['foundations', 'core', 'forms'] },
  { name: 'ai', dependencies: ['foundations', 'core', 'forms', 'overlays', 'content', 'feedback'] },
  { name: 'charts', dependencies: ['foundations', 'core', 'forms', 'overlays', 'feedback'] },
  {
    name: 'kits',
    dependencies: [
      'foundations',
      'core',
      'forms',
      'overlays',
      'feedback',
      'layout',
      'collections',
      'content',
      'charts',
    ],
  },
  {
    name: 'teaching',
    dependencies: ['foundations', 'core', 'forms', 'overlays', 'feedback', 'navigation', 'layout', 'content', 'charts'],
  },
  {
    name: 'unsafe',
    dependencies: [
      'foundations',
      'core',
      'forms',
      'overlays',
      'feedback',
      'navigation',
      'layout',
      'collections',
      'charts',
    ],
  },
  { name: 'extend', dependencies: ['foundations', 'core', 'collections', 'charts'] },
  { name: 'verify', dependencies: [] },
];

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Keep module dependencies acyclic.',
      from: { path: '^packages/', pathNot: '[.]stories[.]tsx$' },
      to: { circular: true },
    },
    ...MODULES.map(({ name, dependencies }) => {
      const allowed = [name, ...dependencies].join('|');
      return {
        name: `elements-${name}-layer`,
        severity: 'error',
        comment: `packages/${name} may depend only on ${allowed}.`,
        from: { path: `^packages/${name}/src/`, pathNot: '[.]stories[.]tsx$' },
        to: { path: '^packages/', pathNot: `^packages/(?:${allowed})/src/` },
      };
    }),
    {
      name: 'confine-tanstack-table',
      severity: 'error',
      comment: 'Confine @tanstack/react-table to packages/collections.',
      from: { path: '^packages/', pathNot: '^packages/collections/' },
      to: { path: 'node_modules/@tanstack/react-table' },
    },
    {
      name: 'confine-content-vendors',
      severity: 'error',
      comment: 'Confine @pierre/*, streamdown, and strip-ansi to packages/content.',
      from: { path: '^packages/', pathNot: '^packages/content/' },
      to: { path: 'node_modules/(?:@pierre/|streamdown|strip-ansi)' },
    },
    {
      name: 'no-catalog-in-runtime',
      severity: 'error',
      comment: 'Runtime packages must not import recipes, stories, or .storybook.',
      from: { path: '^packages/', pathNot: '[.]stories[.]tsx$' },
      to: { path: '^(?:recipes/|[.]storybook/|.*[.]stories[.]tsx$)' },
    },
  ],
  options: {
    // SWC reads type-only imports directly. tsPreCompilationDeps requires the pre-7 TypeScript API.
    parser: 'swc',
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'types', 'default'] },
  },
};
