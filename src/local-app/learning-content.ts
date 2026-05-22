/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

type LearningDifficulty = 'easy' | 'medium' | 'hard';

export interface OfflineQuizQuestion {
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  difficulty: LearningDifficulty;
  topic: string;
}

export interface OfflineResource {
  title: string;
  url: string;
  type: string;
  reason: string;
}

export interface OfflineCodeComparisonRound {
  snippetA: string;
  snippetB: string;
  betterSnippet: 'A' | 'B';
  title: string;
  category: string;
  explanation: string;
  difficulty: LearningDifficulty;
  language: string;
}

export interface OfflineDidYouKnowFact {
  fact: string;
  project: string;
  category: string;
}

export interface OfflineLearningQuizParams {
  languages?: string[];
  topics?: string[];
  focusSkills?: string[];
  difficulty?: string;
  packageDeps?: string[];
  solvedSamples?: string[];
  failedSamples?: string[];
}

export interface OfflineLearningResourcesParams {
  languages?: string[];
  gaps?: string[];
  focusConcepts?: string[];
  packageDeps?: string[];
  workspaces?: string[];
}

export interface OfflineCodeComparisonParams {
  languages?: string[];
  packageDeps?: string[];
  difficulty?: string;
  seenTopics?: string[];
}

export interface OfflineDidYouKnowParams {
  languages?: string[];
  packageDeps?: string[];
  workspaces?: string[];
  seenFacts?: string[];
}

type QuizTemplate = Omit<OfflineQuizQuestion, 'difficulty'>;
type ResourceTemplate = {
  id: string;
  tags: string[];
  title: string;
  url: string;
  type: string;
  reason: (ctx: {
    language: string;
    focusTopic: string;
    workspace: string;
    dependency: string;
  }) => string;
};
type FactTemplate = {
  id: string;
  tags: string[];
  category: string;
  fact: (ctx: {
    language: string;
    workspace: string;
    dependency: string;
  }) => string;
  project: (ctx: {
    language: string;
    workspace: string;
    dependency: string;
  }) => string;
};
type ComparisonTemplate = Omit<OfflineCodeComparisonRound, 'difficulty' | 'language'> & {
  id: string;
  families: string[];
};

const LANGUAGE_ALIASES: Record<string, string> = {
  csharp: 'c#',
  golang: 'go',
  javascript: 'javascript',
  js: 'javascript',
  jsx: 'javascript',
  node: 'javascript',
  py: 'python',
  python: 'python',
  rs: 'rust',
  rust: 'rust',
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
};

const TOPIC_LABELS: Record<string, string> = {
  architecture: 'System Architecture',
  async: 'Async & Concurrency',
  'control-flow': 'Control Flow',
  'data-structs': 'Data Structures',
  'error-handling': 'Error Handling',
  generics: 'Generics & Metaprogramming',
  internals: 'Language Internals',
  modules: 'Modules & Packages',
  patterns: 'Design Patterns',
  performance: 'Performance',
  security: 'Security',
  syntax: 'Syntax & Idioms',
  testing: 'Testing & QA',
  'type-system': 'Type System',
};

const DEFAULT_TOPIC_ORDER = [
  'type-system',
  'async',
  'testing',
  'performance',
  'security',
  'modules',
  'patterns',
  'architecture',
] as const;

const QUIZ_TEMPLATES: Record<string, QuizTemplate> = {
  syntax: {
    topic: TOPIC_LABELS.syntax,
    question: 'Which refactor makes the next review pass easier without changing behavior?',
    choices: [
      'Keep single-letter names because file is already familiar',
      'Use intention-revealing names and one level of abstraction per helper',
      'Inline more branches so related logic stays in one function',
      'Rely on comments instead of reshaping the code',
    ],
    correctIndex: 1,
    explanation: 'Readable names plus tight helper boundaries lower review cost and make later bugs easier to isolate.',
  },
  'control-flow': {
    topic: TOPIC_LABELS['control-flow'],
    question: 'Which flow is safest when invalid input should stop work immediately?',
    choices: [
      'Nest more `if` statements so every case stays together',
      'Use early returns for invalid states, then keep happy path linear',
      'Catch every possible branch in one `switch` with shared mutable state',
      'Fall through default branch, then fix up state later',
    ],
    correctIndex: 1,
    explanation: 'Early exits keep invariants obvious and reduce the chance of half-updated state leaking into later steps.',
  },
  'data-structs': {
    topic: TOPIC_LABELS['data-structs'],
    question: 'You need repeated membership checks in a hot path. Which structure is strongest default?',
    choices: [
      'Array or list with `includes` inside the loop',
      'Set or map keyed by the lookup value',
      'String concatenation plus `indexOf`',
      'Nested arrays so insertion stays flexible',
    ],
    correctIndex: 1,
    explanation: 'Sets and maps give stable lookup semantics and avoid repeated linear scans as input size grows.',
  },
  'error-handling': {
    topic: TOPIC_LABELS['error-handling'],
    question: 'Which pattern best preserves useful failure context?',
    choices: [
      'Catch everything and return success defaults so callers stay simple',
      'Wrap boundary failures with domain context, then rethrow or return typed errors',
      'Log error once, then discard original cause',
      'Convert every failure to a boolean',
    ],
    correctIndex: 1,
    explanation: 'Boundary context plus original cause makes retries, alerts, and incident review far easier.',
  },
  'type-system': {
    topic: TOPIC_LABELS['type-system'],
    question: 'Which option keeps contracts precise as code grows?',
    choices: [
      'Use `any` or broad base types to avoid friction during refactors',
      'Model boundary data with narrow types and validate before widening',
      'Cast once at entrypoint, trust everything downstream',
      'Duplicate near-identical shapes so each call site stays local',
    ],
    correctIndex: 1,
    explanation: 'Narrow boundary types catch drift early and keep unsafe assumptions from spreading through the codebase.',
  },
  modules: {
    topic: TOPIC_LABELS.modules,
    question: 'Which module shape scales better under ongoing feature work?',
    choices: [
      'Export many internals so tests can reach every branch',
      'Expose small public API, keep helpers private, and separate side-effect code from pure logic',
      'Put parsing, persistence, and UI wiring in same file for discoverability',
      'Prefer circular imports so modules can share state freely',
    ],
    correctIndex: 1,
    explanation: 'A tight module surface reduces accidental coupling and keeps test seams stable.',
  },
  async: {
    topic: TOPIC_LABELS.async,
    question: 'Which async pattern keeps failures visible to the caller?',
    choices: [
      'Start async work and do not await or return the promise',
      'Return or await the promise, then handle errors at the boundary',
      'Wrap each await in an empty catch so the task can continue',
      'Convert async results to mutable globals for later polling',
    ],
    correctIndex: 1,
    explanation: 'Returning or awaiting the promise preserves error propagation and makes retries or telemetry reliable.',
  },
  generics: {
    topic: TOPIC_LABELS.generics,
    question: 'Which generic design keeps helpers reusable without losing safety?',
    choices: [
      'Use unconstrained generic types for every helper',
      'Add only the smallest constraints needed by the helper contract',
      'Replace generics with string keys and runtime casts everywhere',
      'Duplicate function per input shape so inference never matters',
    ],
    correctIndex: 1,
    explanation: 'Minimal constraints preserve reuse while still documenting what the helper actually requires.',
  },
  testing: {
    topic: TOPIC_LABELS.testing,
    question: 'Which test is strongest for long-term confidence?',
    choices: [
      'Snapshot large objects so every change is visible',
      'Use deterministic fixtures and assert one behavior per failure mode',
      'Mock every dependency, even pure helpers, so tests stay isolated',
      'Only test happy path because failures are rare',
    ],
    correctIndex: 1,
    explanation: 'Deterministic fixtures plus behavior-focused assertions fail for the right reasons and survive refactors better.',
  },
  performance: {
    topic: TOPIC_LABELS.performance,
    question: 'Which optimization is best first move in a suspected hot path?',
    choices: [
      'Rewrite code in lower-level language immediately',
      'Measure first, then remove repeated work or allocations from inner loops',
      'Inline all helpers because function calls are always the bottleneck',
      'Cache everything globally regardless of invalidation cost',
    ],
    correctIndex: 1,
    explanation: 'Profiling first prevents cargo-cult optimization and usually exposes a small inner-loop fix with clear payoff.',
  },
  patterns: {
    topic: TOPIC_LABELS.patterns,
    question: 'Which design move helps features land without cross-cutting churn?',
    choices: [
      'Centralize mutable shared state so every module can adjust behavior',
      'Push side effects to adapters and keep core logic behind explicit interfaces',
      'Expose inheritance trees for every workflow variant',
      'Duplicate orchestration logic to keep files independent',
    ],
    correctIndex: 1,
    explanation: 'Stable interfaces around side effects keep core decisions testable and reduce integration churn.',
  },
  security: {
    topic: TOPIC_LABELS.security,
    question: 'Which practice is safest for user-controlled input?',
    choices: [
      'Trust internal users because app is not public internet-facing',
      'Validate and encode at boundary, then pass structured values downstream',
      'Strip only angle brackets and assume remaining input is safe',
      'Store raw input once, sanitize only at render time if bug appears',
    ],
    correctIndex: 1,
    explanation: 'Boundary validation plus structured data prevents injection classes from leaking across layers.',
  },
  architecture: {
    topic: TOPIC_LABELS.architecture,
    question: 'Which boundary keeps a local-first app easier to port and test?',
    choices: [
      'Let UI call storage and parser code directly for fewer files',
      'Separate parsing, analysis, and transport behind small runtime-neutral seams',
      'Share mutable singleton state across adapters to reduce mapping code',
      'Hide workflow in one large service so every feature reuses it',
    ],
    correctIndex: 1,
    explanation: 'Runtime-neutral seams let adapters change without rewriting core analytics or UI behavior.',
  },
  internals: {
    topic: TOPIC_LABELS.internals,
    question: 'Which approach is best when runtime internals might matter?',
    choices: [
      'Assume compiler or runtime will optimize every abstraction away',
      'Use measurement tools to confirm allocations, scheduling, or dispatch costs before tuning',
      'Hand-inline code everywhere so JIT or optimizer has less work',
      'Switch language immediately once performance feels off',
    ],
    correctIndex: 1,
    explanation: 'Runtime internals matter only after measurement shows they dominate the real workload.',
  },
};

const RESOURCE_TEMPLATES: ResourceTemplate[] = [
  {
    id: 'typescript-handbook',
    tags: ['typescript', 'type-system', 'syntax'],
    title: 'TypeScript Handbook',
    url: 'https://www.typescriptlang.org/docs/handbook/intro.html',
    type: 'Language',
    reason: ({ focusTopic }) => `Best default for sharpening ${focusTopic || 'TypeScript fundamentals'} with official guidance.`,
  },
  {
    id: 'typescript-narrowing',
    tags: ['typescript', 'type-system'],
    title: 'TypeScript Narrowing',
    url: 'https://www.typescriptlang.org/docs/handbook/2/narrowing.html',
    type: 'Concept',
    reason: () => 'Useful when boundary data needs precise guards instead of broad casts.',
  },
  {
    id: 'mdn-async',
    tags: ['javascript', 'typescript', 'async'],
    title: 'MDN async function',
    url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function',
    type: 'Concept',
    reason: ({ language }) => `Good refresher for ${language} async control flow and error propagation.`,
  },
  {
    id: 'python-tutorial',
    tags: ['python', 'syntax', 'modules'],
    title: 'Python Tutorial',
    url: 'https://docs.python.org/3/tutorial/',
    type: 'Language',
    reason: ({ focusTopic }) => `Official Python path for tightening ${focusTopic || 'core language'} habits.`,
  },
  {
    id: 'python-asyncio',
    tags: ['python', 'async'],
    title: 'asyncio Documentation',
    url: 'https://docs.python.org/3/library/asyncio.html',
    type: 'Concept',
    reason: () => 'Strong follow-up when concurrency behavior, scheduling, or cancellation feels fuzzy.',
  },
  {
    id: 'rust-book',
    tags: ['rust', 'syntax', 'modules', 'type-system'],
    title: 'The Rust Programming Language',
    url: 'https://doc.rust-lang.org/book/',
    type: 'Language',
    reason: ({ focusTopic }) => `Canonical Rust resource for ${focusTopic || 'ownership and module design'}.`,
  },
  {
    id: 'tour-of-go',
    tags: ['go', 'syntax', 'modules', 'control-flow'],
    title: 'A Tour of Go',
    url: 'https://go.dev/tour/list',
    type: 'Language',
    reason: ({ focusTopic }) => `Fast path to revisit ${focusTopic || 'core Go patterns'} with runnable examples.`,
  },
  {
    id: 'playwright-docs',
    tags: ['playwright', 'testing'],
    title: 'Playwright Docs',
    url: 'https://playwright.dev/docs/intro',
    type: 'Practice',
    reason: ({ workspace }) => `Fits ${workspace || 'current'} test flows when browser coverage needs stable offline smoke checks.`,
  },
  {
    id: 'vitest-guide',
    tags: ['vitest', 'testing'],
    title: 'Vitest Guide',
    url: 'https://vitest.dev/guide/',
    type: 'Practice',
    reason: () => 'Useful for deterministic fixtures, mocking boundaries, and focused unit verification.',
  },
  {
    id: 'preact-guide',
    tags: ['preact', 'patterns'],
    title: 'Preact Guide',
    url: 'https://preactjs.com/guide/v10/getting-started',
    type: 'Framework',
    reason: ({ workspace }) => `Relevant if ${workspace || 'this repo'} keeps reusing lightweight UI components across runtimes.`,
  },
  {
    id: 'vite-guide',
    tags: ['vite', 'modules', 'performance'],
    title: 'Vite Guide',
    url: 'https://vite.dev/guide/',
    type: 'Framework',
    reason: () => 'Good reference when fast local builds and module boundaries matter.',
  },
  {
    id: 'node-learn',
    tags: ['node', 'javascript', 'modules'],
    title: 'Learn Node.js',
    url: 'https://nodejs.org/en/learn',
    type: 'Framework',
    reason: () => 'Useful for server-side module, stream, and runtime behavior questions.',
  },
  {
    id: 'refactoring-guru',
    tags: ['patterns', 'architecture'],
    title: 'Refactoring.Guru Design Patterns',
    url: 'https://refactoring.guru/design-patterns',
    type: 'Concept',
    reason: ({ focusTopic }) => `Good visual reference when ${focusTopic || 'design patterns'} needs concrete tradeoff examples.`,
  },
  {
    id: 'owasp-top-ten',
    tags: ['security'],
    title: 'OWASP Top 10',
    url: 'https://owasp.org/www-project-top-ten/',
    type: 'Concept',
    reason: () => 'Best quick scan for boundary validation, auth, and injection risks.',
  },
  {
    id: 'system-design-primer',
    tags: ['architecture', 'performance'],
    title: 'System Design Primer',
    url: 'https://github.com/donnemartin/system-design-primer',
    type: 'Practice',
    reason: ({ focusTopic }) => `Strong next step when ${focusTopic || 'system architecture'} needs larger-scale examples.`,
  },
  {
    id: 'exercism',
    tags: ['general', 'testing', 'syntax'],
    title: 'Exercism',
    url: 'https://exercism.org/',
    type: 'Practice',
    reason: ({ language }) => `Good hands-on practice loop for ${language || 'current stack'} without depending on cloud generation.`,
  },
];

const FACT_TEMPLATES: FactTemplate[] = [
  {
    id: 'ts-satisfies',
    tags: ['typescript'],
    category: 'api',
    fact: () => 'TypeScript `satisfies` checks config shape without widening literal types, so key maps stay precise during refactors.',
    project: ({ workspace }) => workspace,
  },
  {
    id: 'js-allsettled',
    tags: ['javascript', 'typescript'],
    category: 'debug',
    fact: () => '`Promise.allSettled` keeps partial failure detail that `Promise.all` drops on first rejection, which is useful for batch diagnostics.',
    project: ({ workspace, language }) => workspace || language,
  },
  {
    id: 'python-pathlib',
    tags: ['python'],
    category: 'api',
    fact: () => '`pathlib.Path` composes file reads, writes, and path joins more cleanly than manual string handling in most utility code.',
    project: ({ workspace, language }) => workspace || language,
  },
  {
    id: 'rust-clippy-fix',
    tags: ['rust'],
    category: 'debug',
    fact: () => '`cargo clippy --fix` can apply many low-risk lint suggestions before review, which is good for churn-heavy cleanup patches.',
    project: ({ workspace, language }) => workspace || language,
  },
  {
    id: 'go-errors-join',
    tags: ['go'],
    category: 'api',
    fact: () => 'Go `errors.Join` lets you return multiple related failures without discarding the original cause chain.',
    project: ({ workspace, language }) => workspace || language,
  },
  {
    id: 'vitest-time',
    tags: ['vitest'],
    category: 'config',
    fact: () => 'Vitest fake timers plus `vi.setSystemTime()` make date-heavy analytics tests deterministic instead of flaky around local clock drift.',
    project: ({ dependency, workspace }) => dependency || workspace,
  },
  {
    id: 'playwright-storage',
    tags: ['playwright'],
    category: 'debug',
    fact: () => 'Playwright storage state lets one authenticated setup seed later browser tests, which cuts repeated login noise.',
    project: ({ dependency, workspace }) => dependency || workspace,
  },
  {
    id: 'preact-signals',
    tags: ['preact'],
    category: 'performance',
    fact: () => 'Preact can update small reactive islands cheaply, which is handy when analytics dashboards redraw frequently.',
    project: ({ dependency, workspace }) => dependency || workspace,
  },
  {
    id: 'vite-glob',
    tags: ['vite'],
    category: 'config',
    fact: () => '`import.meta.glob` in Vite builds a static file map at compile time, which avoids runtime filesystem lookups in browser code.',
    project: ({ dependency, workspace }) => dependency || workspace,
  },
  {
    id: 'security-encode',
    tags: ['security'],
    category: 'pitfall',
    fact: ({ workspace }) => `In ${workspace || 'local apps'}, encoding at the first URL or HTML boundary prevents subtle injection bugs from surfacing later in shared UI helpers.`,
    project: ({ workspace }) => workspace,
  },
  {
    id: 'tests-focused',
    tags: ['testing', 'general'],
    category: 'pitfall',
    fact: ({ workspace, language }) => `In ${workspace || language || 'this stack'}, narrow assertions usually outlive snapshots when UI text or data ordering changes.`,
    project: ({ workspace, language }) => workspace || language,
  },
];

const COMPARISON_TEMPLATES: ComparisonTemplate[] = [
  {
    id: 'set-membership',
    families: ['javascript', 'typescript', 'python', 'go', 'rust', 'generic'],
    title: 'Filter flagged records',
    category: 'performance',
    betterSnippet: 'B',
    snippetA: `const flagged = users.filter(user => flaggedIds.includes(user.id));`,
    snippetB: `const flaggedIdSet = new Set(flaggedIds);
const flagged = users.filter(user => flaggedIdSet.has(user.id));`,
    explanation: 'Snippet B avoids repeated linear membership checks and scales better once the flagged list grows.',
  },
  {
    id: 'await-batch',
    families: ['javascript', 'typescript', 'generic'],
    title: 'Load JSON configs concurrently',
    category: 'correctness',
    betterSnippet: 'B',
    snippetA: `const configs = files.map(async file => JSON.parse(await fs.readFile(file, 'utf8')));
return configs;`,
    snippetB: `return Promise.all(
  files.map(async file => JSON.parse(await fs.readFile(file, 'utf8'))),
);`,
    explanation: 'Snippet B returns the real resolved values instead of leaking an array of pending promises to callers.',
  },
  {
    id: 'asyncio-batch',
    families: ['python'],
    title: 'Load JSON configs concurrently',
    category: 'correctness',
    betterSnippet: 'B',
    snippetA: `configs = [read_json(path) for path in files]
return configs`,
    snippetB: `configs = await asyncio.gather(*(read_json(path) for path in files))
return configs`,
    explanation: 'Snippet B resolves the async work before returning so callers receive parsed configs, not coroutine objects.',
  },
  {
    id: 'go-wrap-error',
    families: ['go'],
    title: 'Load JSON configs concurrently',
    category: 'correctness',
    betterSnippet: 'B',
    snippetA: `if err != nil {
  return nil, err
}`,
    snippetB: `if err != nil {
  return nil, fmt.Errorf("read config %s: %w", file, err)
}`,
    explanation: 'Snippet B keeps the original error while adding file-level context that speeds debugging.',
  },
  {
    id: 'rust-context',
    families: ['rust'],
    title: 'Load JSON configs concurrently',
    category: 'correctness',
    betterSnippet: 'B',
    snippetA: `let config = std::fs::read_to_string(path)?;
parse_config(&config)`,
    snippetB: `let config = std::fs::read_to_string(path)
    .map_err(|err| format!("read {}: {err}", path.display()))?;
parse_config(&config)`,
    explanation: 'Snippet B preserves the failing path, which matters once multiple files feed the same pipeline.',
  },
  {
    id: 'encode-url',
    families: ['javascript', 'typescript', 'generic'],
    title: 'Build user search link',
    category: 'security',
    betterSnippet: 'B',
    snippetA: 'const url = `/search?q=${query}&team=${team}`;',
    snippetB: 'const url = `/search?q=${encodeURIComponent(query)}&team=${encodeURIComponent(team)}`;',
    explanation: 'Snippet B treats user-controlled values as data, not raw URL fragments, and avoids broken or unsafe links.',
  },
  {
    id: 'python-params',
    families: ['python'],
    title: 'Build user search link',
    category: 'security',
    betterSnippet: 'B',
    snippetA: "url = f'/search?q={query}&team={team}'",
    snippetB: "url = '/search?' + urlencode({'q': query, 'team': team})",
    explanation: 'Snippet B lets the encoder handle escaping so special characters do not corrupt the request.',
  },
  {
    id: 'map-errors',
    families: ['javascript', 'typescript', 'python', 'go', 'rust', 'generic'],
    title: 'Summarize API results',
    category: 'readability',
    betterSnippet: 'B',
    snippetA: `return items.reduce((acc, item) => {
  if (item.ok) acc.success.push(item.value);
  else acc.failed.push(item.error);
  return acc;
}, { success: [], failed: [] });`,
    snippetB: `const success: string[] = [];
const failed: string[] = [];
for (const item of items) {
  if (item.ok) success.push(item.value);
  else failed.push(item.error);
}
return { success, failed };`,
    explanation: 'Both work, but snippet B makes mutation explicit and keeps the control flow easier to audit during debugging.',
  },
];

function normalizeTextList(values: string[] | undefined, limit = 20): string[] {
  if (!Array.isArray(values)) {
    return [];
  }
  return [...new Set(values
    .map(value => value.trim())
    .filter(Boolean)
    .slice(0, limit))];
}

function normalizeLanguage(value: string | undefined): string {
  if (!value) {
    return 'general';
  }
  return LANGUAGE_ALIASES[value.trim().toLowerCase()] ?? value.trim().toLowerCase();
}

function toDifficulty(value: string | undefined): LearningDifficulty {
  return value === 'easy' || value === 'medium' || value === 'hard' ? value : 'medium';
}

function stableHash(text: string): number {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function rotate<T>(items: T[], seed: number): T[] {
  if (items.length === 0) {
    return [];
  }
  const offset = seed % items.length;
  return [...items.slice(offset), ...items.slice(0, offset)];
}

function rotateQuizChoices(question: OfflineQuizQuestion, seed: number): OfflineQuizQuestion {
  if (question.choices.length <= 1) return question;
  const offset = (seed % (question.choices.length - 1)) + 1;
  return {
    ...question,
    choices: [...question.choices.slice(offset), ...question.choices.slice(0, offset)],
    correctIndex: (question.correctIndex - offset + question.choices.length) % question.choices.length,
  };
}

function maybeFlipComparison(round: OfflineCodeComparisonRound, seed: number): OfflineCodeComparisonRound {
  if (seed % 2 === 0) return round;
  return {
    ...round,
    snippetA: round.snippetB,
    snippetB: round.snippetA,
    betterSnippet: round.betterSnippet === 'A' ? 'B' : 'A',
  };
}

function pickPrimaryLanguage(languages: string[]): string {
  return languages[0] ?? 'General engineering';
}

function displayLanguage(language: string): string {
  switch (language) {
    case 'typescript': return 'TypeScript';
    case 'javascript': return 'JavaScript';
    case 'python': return 'Python';
    case 'rust': return 'Rust';
    case 'go': return 'Go';
    default: return language === 'general' ? 'General engineering' : `${language[0]?.toUpperCase() ?? ''}${language.slice(1)}`;
  }
}

function normalizeTopic(value: string): string | null {
  const lower = value.toLowerCase();
  if (lower.includes('architect') || lower.includes('system design')) return 'architecture';
  if (lower.includes('async') || lower.includes('concurr')) return 'async';
  if (lower.includes('control') || lower.includes('loop') || lower.includes('branch')) return 'control-flow';
  if (lower.includes('data') || lower.includes('array') || lower.includes('map') || lower.includes('set')) return 'data-structs';
  if (lower.includes('error') || lower.includes('exception')) return 'error-handling';
  if (lower.includes('generic') || lower.includes('meta')) return 'generics';
  if (lower.includes('internal') || lower.includes('runtime') || lower.includes('memory model')) return 'internals';
  if (lower.includes('module') || lower.includes('package') || lower.includes('import')) return 'modules';
  if (lower.includes('pattern') || lower.includes('solid')) return 'patterns';
  if (lower.includes('perform') || lower.includes('profil')) return 'performance';
  if (lower.includes('security') || lower.includes('auth') || lower.includes('owasp')) return 'security';
  if (lower.includes('syntax') || lower.includes('idiom') || lower.includes('style')) return 'syntax';
  if (lower.includes('test') || lower.includes('qa')) return 'testing';
  if (lower.includes('type')) return 'type-system';
  return null;
}

function deriveTopics(params: {
  focusSkills?: string[];
  topics?: string[];
  focusConcepts?: string[];
  gaps?: string[];
}): string[] {
  const requested = normalizeTextList([
    ...normalizeTextList(params.focusSkills ?? []),
    ...normalizeTextList(params.topics ?? []),
    ...normalizeTextList(params.focusConcepts ?? []),
    ...normalizeTextList(params.gaps ?? []),
  ]);
  const topics = requested
    .map(normalizeTopic)
    .filter((value): value is string => Boolean(value));

  for (const fallback of DEFAULT_TOPIC_ORDER) {
    if (!topics.includes(fallback)) {
      topics.push(fallback);
    }
  }
  return topics.slice(0, 8);
}

function matchingTags(languages: string[], deps: string[], topics: string[]): string[] {
  return [...new Set([
    ...languages,
    ...deps.map(dep => dep.toLowerCase()),
    ...topics,
    'general',
  ])];
}

function scoreTags(templateTags: string[], languages: string[], deps: string[], topics: string[]): number {
  let score = 0;
  for (const tag of templateTags) {
    if (deps.includes(tag)) score += 5;
    if (languages.includes(tag)) score += 4;
    if (topics.includes(tag)) score += 3;
    if (tag === 'general') score += 1;
  }
  return score;
}

function dependencyHints(deps: string[]): { primary: string; all: string[] } {
  const all = normalizeTextList(deps, 30).map(dep => dep.toLowerCase());
  return {
    primary: all[0] ?? '',
    all,
  };
}

function comparisonFamily(language: string): string {
  return ['typescript', 'javascript', 'python', 'go', 'rust'].includes(language) ? language : 'generic';
}

export function generateOfflineLearningQuiz(params: OfflineLearningQuizParams): OfflineQuizQuestion[] {
  const languages = normalizeTextList(params.languages, 10).map(normalizeLanguage);
  const displayLang = displayLanguage(pickPrimaryLanguage(languages));
  const difficulty = toDifficulty(params.difficulty);
  const topics = deriveTopics(params);
  const seenQuestions = new Set(normalizeTextList([
    ...normalizeTextList(params.solvedSamples ?? [], 50),
    ...normalizeTextList(params.failedSamples ?? [], 50),
  ], 100));
  const seed = stableHash([displayLang, difficulty, topics.join('|'), [...seenQuestions].join('|')].join('|'));
  const orderedTopics = rotate(topics, seed);
  const unseenTopics = orderedTopics.filter(topicId => {
    const template = QUIZ_TEMPLATES[topicId] ?? QUIZ_TEMPLATES.syntax;
    const question = template.question.replaceAll('TypeScript', displayLang);
    return !seenQuestions.has(question);
  });
  const selectedTopics = [...unseenTopics, ...orderedTopics]
    .filter((topicId, index, values) => values.indexOf(topicId) === index)
    .slice(0, 5);

  return selectedTopics.map(topicId => {
    const template = QUIZ_TEMPLATES[topicId] ?? QUIZ_TEMPLATES.syntax;
    return rotateQuizChoices({
      ...template,
      question: template.question.replaceAll('TypeScript', displayLang),
      explanation: template.explanation.replaceAll('TypeScript', displayLang),
      difficulty,
    }, stableHash(`${seed}|${topicId}`));
  });
}

export function generateOfflineLearningResources(params: OfflineLearningResourcesParams): OfflineResource[] {
  const languages = normalizeTextList(params.languages, 10).map(normalizeLanguage);
  const topics = deriveTopics(params);
  const deps = dependencyHints(params.packageDeps ?? []);
  const workspaces = normalizeTextList(params.workspaces, 10);
  const context = {
    language: displayLanguage(pickPrimaryLanguage(languages)),
    focusTopic: TOPIC_LABELS[topics[0]] ?? 'current gaps',
    workspace: workspaces[0] ?? 'current workspace',
    dependency: deps.primary,
  };
  const tags = matchingTags(languages, deps.all, topics);
  const selected = RESOURCE_TEMPLATES
    .filter(template => template.tags.some(tag => tags.includes(tag)))
    .map(template => ({ template, score: scoreTags(template.tags, languages, deps.all, topics) }))
    .sort((left, right) => right.score - left.score || left.template.id.localeCompare(right.template.id))
    .map(entry => entry.template);

  const seenUrls = new Set<string>();
  const resources: OfflineResource[] = [];
  for (const template of selected) {
    if (seenUrls.has(template.url)) {
      continue;
    }
    seenUrls.add(template.url);
    resources.push({
      title: template.title,
      url: template.url,
      type: template.type,
      reason: template.reason(context),
    });
    if (resources.length >= 6) {
      break;
    }
  }
  return resources;
}

export function generateOfflineCodeComparison(params: OfflineCodeComparisonParams): OfflineCodeComparisonRound[] {
  const languages = normalizeTextList(params.languages, 10).map(normalizeLanguage);
  const language = pickPrimaryLanguage(languages);
  const family = comparisonFamily(language);
  const difficulty = toDifficulty(params.difficulty);
  const seenTopics = new Set(normalizeTextList(params.seenTopics, 20));
  const seed = stableHash([language, difficulty, [...seenTopics].join('|')].join('|'));
  const candidates = rotate(
    COMPARISON_TEMPLATES.filter(template => template.families.includes(family)),
    seed,
  );

  const rounds: OfflineCodeComparisonRound[] = [];
  const unplayed = candidates.filter(template => !seenTopics.has(template.title));
  const selected = unplayed.length > 0 ? unplayed : candidates;
  for (const template of selected) {
    rounds.push(maybeFlipComparison({
      title: template.title,
      category: template.category,
      betterSnippet: template.betterSnippet,
      snippetA: template.snippetA,
      snippetB: template.snippetB,
      explanation: template.explanation,
      difficulty,
      language: displayLanguage(language),
    }, stableHash(`${seed}|${template.title}`)));
    if (rounds.length >= 3) {
      break;
    }
  }
  return rounds;
}

export function generateOfflineDidYouKnow(params: OfflineDidYouKnowParams): OfflineDidYouKnowFact[] {
  const languages = normalizeTextList(params.languages, 10).map(normalizeLanguage);
  const deps = dependencyHints(params.packageDeps ?? []);
  const workspaces = normalizeTextList(params.workspaces, 10);
  const seenFacts = new Set(normalizeTextList(params.seenFacts, 30));
  const context = {
    language: displayLanguage(pickPrimaryLanguage(languages)),
    workspace: workspaces[0] ?? displayLanguage(pickPrimaryLanguage(languages)),
    dependency: deps.primary,
  };
  const tags = matchingTags(languages, deps.all, ['testing', 'security']);
  const facts: OfflineDidYouKnowFact[] = [];
  const selected = FACT_TEMPLATES
    .filter(candidate => candidate.tags.some(tag => tags.includes(tag)))
    .map(candidate => ({ candidate, score: scoreTags(candidate.tags, languages, deps.all, ['testing', 'security']) }))
    .sort((left, right) => right.score - left.score || left.candidate.id.localeCompare(right.candidate.id))
    .map(entry => entry.candidate);
  for (const template of selected) {
    const fact = template.fact(context);
    if (seenFacts.has(fact)) {
      continue;
    }
    facts.push({
      fact,
      project: template.project(context),
      category: template.category,
    });
    if (facts.length >= 5) {
      break;
    }
  }
  return facts;
}
