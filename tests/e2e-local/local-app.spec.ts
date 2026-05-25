import { expect, test } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalApp } from '../../src/local-app/server';
import { createCorePublicApi, type CorePublicApi } from '../../src/core/public-api';
import type { Session, SessionRequest } from '../../src/core/types';

const IMAGE_SESSION_FIXTURE_PATH = join(process.cwd(), 'tests', 'fixtures', 'image-session.json');

function makeRequest(overrides: Partial<SessionRequest> = {}): SessionRequest {
  return {
    requestId: 'req-1',
    timestamp: Date.UTC(2026, 4, 2, 10),
    messageText: 'Implement dashboard API',
    responseText: 'Done',
    isCanceled: false,
    agentName: 'Codex',
    agentMode: 'agent',
    modelId: 'gpt-5.4',
    toolsUsed: [],
    editedFiles: [],
    referencedFiles: [],
    slashCommand: '',
    variableKinds: {},
    customInstructions: [],
    skillsUsed: [],
    firstProgress: 100,
    totalElapsed: 500,
    messageLength: 24,
    responseLength: 4,
    userCode: [],
    aiCode: [{ language: 'typescript', loc: 12 }],
    toolConfirmations: [],
    promptTokens: 18_000,
    completionTokens: 1_200,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    compaction: null,
    todoSnapshot: null,
    workType: 'feature',
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  const requests = overrides.requests ?? [makeRequest()];
  return {
    sessionId: 'sess-1',
    workspaceId: 'ws-1',
    workspaceName: 'coach-fixture',
    location: 'local',
    harness: 'Codex',
    creationDate: Date.UTC(2026, 4, 2, 9),
    lastMessageDate: Date.UTC(2026, 4, 3, 11),
    requestCount: requests.length,
    requests,
    ...overrides,
  };
}

function makeFixtureCore(): CorePublicApi {
  const core = createCorePublicApi();
  return {
    ...core,
    parser: {
      ...core.parser,
      clearCache: () => {},
      findLogsDirs: () => ['/fixture/logs'],
      parseAllLogsAsyncDetailed: async () => ({
        result: {
          sessions: [
            makeSession({
              sessionId: 'skill-sess-1',
              requests: [
                makeRequest({
                  requestId: 'req-1',
                  messageText: 'Package coach extension build workflow with jquery',
                  messageLength: 38,
                  promptTokens: 14_000,
                  variableKinds: { image: 1 },
                }),
                makeRequest({
                  requestId: 'req-2',
                  timestamp: Date.UTC(2026, 4, 3, 11),
                  messageText: 'Package coach extension build workflow with jquery',
                  messageLength: 38,
                  promptTokens: 22_000,
                }),
              ],
            }),
            makeSession({
              sessionId: 'skill-sess-2',
              creationDate: Date.UTC(2026, 4, 12, 9),
              lastMessageDate: Date.UTC(2026, 4, 13, 11),
              requests: [
                makeRequest({
                  requestId: 'req-3',
                  timestamp: Date.UTC(2026, 4, 12, 10),
                  messageText: 'Package coach extension build workflow with jquery',
                  messageLength: 38,
                  promptTokens: 26_000,
                }),
                makeRequest({
                  requestId: 'req-4',
                  timestamp: Date.UTC(2026, 4, 13, 11),
                  messageText: 'Package coach extension build workflow with jquery',
                  messageLength: 38,
                  promptTokens: 31_000,
                }),
              ],
            }),
          ],
          editLocIndex: new Map(),
          workspaces: new Map([['ws-1', { id: 'ws-1', name: 'coach-fixture', path: process.cwd() }]]),
          sessionSourceIndex: new Map([['skill-sess-1', {
            kind: 'vscode-session-file',
            filePath: IMAGE_SESSION_FIXTURE_PATH,
            workspaceId: 'ws-1',
            workspaceName: 'coach-fixture',
            harness: 'Codex',
          }]]),
        },
        dirMetas: {},
      }),
    },
  };
}

test('localhost app serves reused primary pages from local data', async ({ page }) => {
  const tempDir = mkdtempSync(join(tmpdir(), 'coach-level-up-state-'));
  const viewStateFile = join(tempDir, 'view-state.json');
  const privacySettingsFile = join(tempDir, 'settings.json');
  const app = createLocalApp({
    core: makeFixtureCore(),
    viewStateFile,
    privacySettingsFile,
    now: () => Date.UTC(2026, 4, 21, 12),
  });

  try {
    await page.route('http://localhost/', async (route) => {
      const response = await app.routeLocalRequest('GET', '/');
      await route.fulfill({
        status: response.statusCode,
        contentType: response.contentType,
        body: response.body,
      });
    });
    await page.route('http://localhost/dist/webview/*', async (route) => {
      const url = new URL(route.request().url());
      const filename = url.pathname.split('/').at(-1);
      if (!filename) {
        await route.fulfill({ status: 404 });
        return;
      }
      const body = await readFile(join(process.cwd(), 'dist', 'webview', filename));
      await route.fulfill({
        status: 200,
        contentType: filename.endsWith('.css') ? 'text/css' : 'application/javascript',
        body,
      });
    });
    await page.route('http://localhost/api/reload', async (route) => {
      const response = await app.routeLocalRequest('POST', '/api/reload');
      await route.fulfill({
        status: response.statusCode,
        contentType: response.contentType,
        body: response.body,
      });
    });
    await page.route('http://localhost/api/rpc', async (route) => {
      const postData = route.request().postData() ?? '';
      const response = await app.routeLocalRequest('POST', '/api/rpc', postData);
      await route.fulfill({
        status: response.statusCode,
        contentType: response.contentType,
        body: response.body,
      });
    });
    await page.route('http://localhost/api/view-state', async (route) => {
      const response = await app.routeLocalRequest(route.request().method(), '/api/view-state', route.request().postData() ?? '');
      await route.fulfill({
        status: response.statusCode,
        contentType: response.contentType,
        body: response.body,
      });
    });
    await page.route('http://localhost/api/privacy/*', async (route) => {
      const url = new URL(route.request().url());
      const response = await app.routeLocalRequest(route.request().method(), url.pathname, route.request().postData() ?? '');
      await route.fulfill({
        status: response.statusCode,
        contentType: response.contentType,
        body: response.body,
      });
    });
    await page.route('http://localhost/api/cache/clear', async (route) => {
      const response = await app.routeLocalRequest('POST', '/api/cache/clear', route.request().postData() ?? '');
      await route.fulfill({
        status: response.statusCode,
        contentType: response.contentType,
        body: response.body,
      });
    });

    await page.goto('http://localhost/');

  await expect(page.locator('#sidebar')).toBeVisible();
  await expect(page.locator('[data-page="dashboard"]')).toBeVisible();
  await expect(page.locator('#sidebar [data-page="burndown"]')).toHaveCount(0);
  const navPages = await page.locator('#sidebar li a[data-page]').evaluateAll((links) =>
    links
      .map((link) => link.getAttribute('data-page'))
      .filter((pageName): pageName is string => Boolean(pageName)),
  );
  expect(navPages).toEqual([
    'dashboard',
    'timeline',
    'image-gallery',
    'output',
    'token-economy',
    'patterns',
    'anti-patterns',
    'skills',
    'config-health',
    'level-up',
    'data-explorer',
    'rule-playground',
    'privacy',
  ]);
  await expect(page.locator('#content')).toContainText('Requests');
  await expect(page.locator('#content')).toContainText('Dashboard vibes sampled across 5 dimensions');
  await expect(page.locator('#content')).toContainText('Context Management');
  await page.locator('.dash-score-detail-btn[data-score-detail="tool-mastery"]').click();
  await expect(page.locator('[data-score-drilldown="dashboard-tool-mastery"]')).toContainText('Current score');
  await expect(page.locator('[data-score-drilldown="dashboard-tool-mastery"]')).toContainText('Delta');

  await page.locator('[data-page="timeline"]').click();
  await expect(page.locator('#content')).toContainText('Timeline');
  await expect(page.locator('#timelineStats')).toContainText('requests');

  await page.locator('[data-page="output"]').click();
  await expect(page.locator('#content')).toContainText('Output');
  await expect(page.locator('#content')).toContainText('AI-Generated LoC');

  await page.locator('[data-page="token-economy"]').click();
  await expect(page.locator('#content')).toContainText('Token Economy');
  await expect(page.locator('[data-token-chart="usage-trend"]')).toBeVisible();
  await expect(page.locator('[data-token-metric="totalTokens"]')).toContainText('measured');
  await expect(page.locator('#content')).toContainText('Top Token Sinks');
  await expect(page.locator('#content')).toContainText('Top Savings Opportunities');
  await expect(page.locator('#content')).toContainText('Savings History');
  await expect(page.locator('#tokenPricingPreview')).toContainText('What-if local cost');
  await page.locator('#tokenInputRate').fill('1.5');
  await expect(page.locator('#tokenPricingPreview')).toContainText('What-if local cost');
  await page.locator('#tokenModelFilter').selectOption('gpt-5.4');
  await expect(page.locator('[data-token-detail="sink"]')).toContainText('request detail');
  await page.locator('[data-token-opportunity]').first().click();
  await expect(page.locator('[data-token-detail="opportunity"]')).toContainText('Privacy limit');

  await page.locator('[data-page="patterns"]').click();
  await expect(page.locator('#content')).toContainText('Activity Patterns');
  await expect(page.locator('#heatmapGrid')).toBeVisible();
  await page.locator('.pattern-tab[data-tab="calendar"]').click();
  await expect(page.locator('#calendarGrid')).toBeVisible();
  await page.locator('.pattern-tab[data-tab="projects"]').click();
  await expect(page.locator('.project-card')).toContainText('coach-fixture');
  await page.locator('.proj-explore-btn').first().click();
  await expect(page.locator('.proj-explore-detail')).toContainText('Activity Summary');

  await page.locator('[data-page="data-explorer"]').click();
  await expect(page.locator('#content')).toContainText('Data Explorer');
  await expect(page.locator('#explorer-field-list')).toContainText('messageLength');

  await page.locator('[data-page="anti-patterns"]').click();
  await expect(page.locator('#content')).toContainText('Anti-Patterns');
  await expect(page.locator('.ap-score-scope')).toContainText('rules loaded');
  await expect(page.locator('.ap-score-scope')).toContainText('not perfect usage');
  await expect(page.locator('.ap-score-card[data-group="context-management"]')).toContainText('Context Management');
  await expect(page.locator('.ap-score-card[data-group="context-management"]')).toContainText('rules triggered');
  await page.locator('.ap-score-detail-btn[data-score-detail="tool-mastery"]').click();
  await expect(page.locator('[data-score-drilldown="anti-patterns-tool-mastery"]')).toContainText('Current score');
  await expect(page.locator('[data-score-drilldown="anti-patterns-tool-mastery"]')).toContainText('Score drivers');
  await page.locator('.ap-tab[data-tab="rules"]').click();
  await expect(page.locator('#content')).toContainText('Rules');
  await expect(page.locator('#content')).toContainText('Built-in');

  await page.locator('[data-page="config-health"]').click();
  await expect(page.locator('#content')).toContainText('Context Health');
  await expect(page.locator('#content')).toContainText('Workspace Context Map');
  await expect(page.locator('#ctxToolProfileSummary')).toContainText('Codex');
  await expect(page.locator('#ctxToolProfileHint')).toContainText('AGENTS.md');
  await page.locator('#ctxToolProfileFilter').selectOption('claude');
  await expect(page.locator('#ctxToolProfileSummary')).toContainText('selected');
  await expect(page.locator('#ctxToolProfileHint')).toContainText('CLAUDE.md');
  await expect(page.locator('#ctxToolProfileHint')).not.toContainText('.github/copilot-instructions.md');
  await page.locator('#ctxToolProfileFilter').selectOption('copilot');
  await expect(page.locator('#ctxToolProfileSummary')).toContainText('selected');
  await expect(page.locator('#ctxToolProfileHint')).toContainText('.github/copilot-instructions.md');
  await page.locator('#ctxScoreCard').click();
  await expect(page.locator('[data-score-drilldown="context-health-overall"]')).toContainText('Previous period');
  await page.locator('#ctxSubTabHardening').click();
  await expect(page.locator('#ctxHardeningSurface')).toContainText('Harness Hardening');
  await expect(page.locator('#ctxHardeningProfile')).toContainText('Codex');
  await expect(page.locator('[data-hardening-history="overall"]')).toContainText('Previous period');
  await expect(page.locator('#ctxHardeningNextAction')).toContainText('Next action');
  await expect(page.locator('.ctx-hardening-dimension')).toHaveCount(11);
  await expect(page.locator('[data-hardening-dimension="instructions"]')).toContainText('Evidence');
  await expect(page.locator('[data-hardening-dimension="instructions"]')).toContainText('Missing');
  await expect(page.locator('[data-hardening-dimension="tool-safety"]')).toContainText('Not applicable');
  await page.locator('#ctxSubTabMgmt').click();
  await expect(page.locator('#content')).toContainText('Context Utilization Trend');
  await page.locator('#ctxMgmtScoreCard').click();
  await expect(page.locator('[data-score-drilldown="context-management-overall"]')).toContainText('Current score');
  await expect(page.locator('[data-score-drilldown="context-management-overall"]')).toContainText('Main causes');

  await page.locator('[data-page="rule-playground"]').click();
  await expect(page.locator('#content')).toContainText('Rule Playground');
  await expect(page.locator('#ref-fields')).toContainText('messageLength');
  await page.locator('#playground-expr').fill('messageLength >= 24');
  await page.locator('#playground-run').click();
  await expect(page.locator('#playground-results')).toContainText('Matched');
  await expect(page.locator('#playground-results')).toContainText('4');

  await page.locator('[data-page="skills"]').click();
  await expect(page.locator('#content')).toContainText('Skill Finder');
  await expect(page.locator('#catalogResults')).toContainText('catalog recommendations disabled');
  await page.locator('#analyzeBtn').click();
  await expect(page.locator('#customResults')).toContainText('Package coach extension');
  await expect(page.locator('#customResults')).toContainText('reusable skill');
  await page.getByRole('button', { name: 'Preview Draft' }).click();
  await expect(page.locator('.sk-preview-details')).toContainText('SKILL.md');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Draft' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('package-coach-extension');
  await expect(page.locator('#customResults')).toContainText('Draft downloaded as');

  await page.locator('[data-page="image-gallery"]').click();
  await expect(page.locator('#content')).toContainText('Coding Moments');
  await expect(page.locator('.img-card')).toHaveCount(1);
  await expect(page.locator('.img-card-img')).toHaveCount(1);

  await page.locator('[data-page="level-up"]').click();
  await expect(page.locator('.learn-page')).toBeVisible();
  await expect(page.locator('#global-lang-picker')).toContainText('TypeScript');
  await expect(page.locator('#quiz-container')).toContainText('Generate TypeScript coding challenges');
  await page.locator('#resources-generate-btn').click();
  await expect(page.locator('.learn-resource-link').first()).toBeVisible();
  await page.locator('#dyk-generate-btn').click();
  await expect(page.locator('.learn-dyk-item').first()).toBeVisible();
  await page.locator('#quiz-generate-btn').click();
  await expect(page.locator('.learn-quiz-card')).toBeVisible();
  await page.locator('.learn-quiz-choice').first().click();
  await expect(page.locator('#quiz-feedback')).toContainText(/Correct|Wrong/);
  await expect(page.locator('.learn-stats')).toContainText('XP');
  for (let index = 0; index < 4; index++) {
    await page.locator('.learn-quiz-next').click();
    await expect(page.locator('.learn-quiz-card')).toBeVisible();
    await page.locator('.learn-quiz-choice').first().click();
    await expect(page.locator('#quiz-feedback')).toContainText(/Correct|Wrong/);
  }
  await page.locator('.learn-quiz-next').click();
  await expect(page.locator('.learn-quiz-done')).toContainText('Round complete');
  await page.locator('#quiz-more-btn').click();
  await expect(page.locator('.learn-quiz-card')).toBeVisible();
  await page.locator('.learn-quiz-choice').first().click();
  await expect(page.locator('#quiz-feedback')).toContainText(/Correct|Wrong/);
  await page.locator('#cr-generate-btn').click();
  await expect(page.locator('.learn-cr-round')).toBeVisible();
  for (let index = 0; index < 3; index++) {
    await page.locator('.learn-cr-snippet').first().click();
    await expect(page.locator('#cr-feedback')).toContainText(/Correct|Not quite/);
    await page.locator('.learn-cr-next').click();
  }
  await expect(page.locator('.learn-cr-done')).toContainText('Round complete');
  await page.locator('#cr-more-btn').click();
  await expect(page.locator('.learn-cr-round')).toBeVisible();
  await page.locator('.learn-cr-snippet').first().click();
  await expect(page.locator('#cr-feedback')).toContainText(/Correct|Not quite/);
  await page.locator('.learn-cr-next').click();
  await expect(page.locator('.learn-cr-done')).toContainText('Round complete');
  await page.locator('#cr-more-btn').click();
  await expect(page.locator('.learn-cr-round')).toBeVisible();
  await page.locator('.learn-cr-snippet').first().click();
  await expect(page.locator('#cr-feedback')).toContainText(/Correct|Not quite/);
  await page.locator('.lab-tab[data-lab-tab="achievements"]').click();
  await expect(page.locator('.ach-page')).toBeVisible();
  await expect(page.locator('.ach-hero-title')).toContainText('AI Engineer Roadmap');
  await expect(page.locator('.ach-stat-row')).toContainText('Peak Reqs/Hr');
  const persistedState = JSON.parse(readFileSync(viewStateFile, 'utf-8')) as {
    learningState?: { xp?: number; solved?: number; failed?: number; cachedQuizzes?: unknown[] };
    achievementState?: { unlockDates?: Record<string, number> };
  };
  expect(persistedState.learningState?.xp).toBeGreaterThanOrEqual(0);
  expect((persistedState.learningState?.solved ?? 0) + (persistedState.learningState?.failed ?? 0)).toBeGreaterThanOrEqual(6);
  expect(persistedState.learningState?.cachedQuizzes?.length).toBeGreaterThan(0);
  expect(Object.keys(persistedState.achievementState?.unlockDates ?? {})).not.toHaveLength(0);
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await page.locator('[data-page="level-up"]').click();
  await expect(page.locator('#lu-badge-learning')).not.toHaveText('');
  await expect(page.locator('#lu-badge-achievements')).not.toHaveText('');
  await expect(page.locator('.learn-quiz-card')).toBeVisible();
  await expect(page.locator('.learn-stats')).toContainText('XP');
  await expect(page.locator('.learn-stats')).toContainText(String(persistedState.learningState?.xp ?? ''));
  await page.locator('.lab-tab[data-lab-tab="achievements"]').click();
  await expect(page.locator('.ach-page')).toBeVisible();
  await expect(page.locator('.ach-roadmap-date').first()).toBeVisible();
  await page.locator('.lab-tab[data-lab-tab="sdlc"]').click();
  await expect(page.locator('.localhost-unsupported-state')).toContainText('SDLC tab not available on localhost yet');
  await page.locator('.lab-tab[data-lab-tab="share"]').click();
  await expect(page.locator('.localhost-unsupported-state')).toContainText('Share tab not available on localhost yet');

  await page.locator('[data-page="anti-patterns"]').click();
  await page.locator('.ap-tab[data-tab="rules"]').click();
  await page.locator('#rule-dsl-ref-btn').click();
  await expect(page.locator('#rule-dsl-ref-modal')).toBeVisible();
  await page.locator('.dsl-tab[data-tab="parser-coverage"]').click();
  await expect(page.locator('#dsl-parser-coverage .coverage-table')).toBeVisible();
  await expect(page.locator('#dsl-parser-coverage')).toContainText('Model ID');
  await expect(page.locator('#dsl-parser-coverage')).toContainText('Codex');
  await page.locator('.coverage-toggle-btn[data-view="preview"]').click();
  await expect(page.locator('#coverage-preview-view')).toContainText('Best-populated sample per harness');
  await page.locator('.preview-field-label[data-field="variableKinds"]').click();
  await expect(page.locator('#coverage-preview-view')).toContainText('focused: Variable Kinds');
  await expect(page.locator('#coverage-preview-view')).toContainText('{image}');
  await page.locator('#rule-dsl-ref-close').click();

  await page.locator('[data-page="privacy"]').click();
  await expect(page.locator('#content')).toContainText('Privacy');
  await expect(page.locator('.privacy-status')).toContainText('Offline');
  await expect(page.locator('#content')).toContainText('/fixture/logs');
  await expect(page.locator('#privacy-full-prompt-toggle')).not.toBeChecked();
  await page.locator('.privacy-control-row .experiment-toggle').click();
  await expect(page.locator('#privacy-full-prompt-toggle')).toBeChecked();
  await expect(page.locator('#content')).toContainText('Privacy settings saved.');
  expect(JSON.parse(readFileSync(privacySettingsFile, 'utf-8'))).toEqual({ fullPromptPersistence: true });
  const downloadExport = page.waitForEvent('download');
  await page.locator('#privacy-export').click();
  const privacyDownload = await downloadExport;
  expect(privacyDownload.suggestedFilename()).toBe('ai-engineer-coach-redacted-2026-05-21.json');
  await expect(page.locator('#content')).toContainText('Redacted export downloaded.');
  await page.locator('#privacy-clear-cache').click();
  await expect(page.locator('#content')).toContainText('Cache cleared');
  await page.route('http://localhost/api/rpc', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'forced local failure' }),
    });
  });
  await page.locator('[data-page="token-economy"]').click();
  await expect(page.locator('.error-boundary')).toContainText('forced local failure');
  await expect(page.locator('.error-hint')).toContainText('refreshing the browser page');
  await expect(page.locator('.error-hint')).not.toContainText('Ctrl+Shift+P');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
