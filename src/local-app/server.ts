/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { join, normalize } from 'node:path';
import type { Analyzer } from '../core/analyzer';
import type { ParseResult } from '../core/parser';
import { extractSessionImages } from '../core/parser-vscode-files';
import { createCorePublicApi, type AnalyzerInput, type CorePublicApi } from '../core/public-api';
import { createTokenEconomyDashboard, type TokenEconomyDashboardFilter } from '../core/token-economy-dashboard';
import { runDetectors, runEmitters } from '../core/detector-registry';
import { FIELD_SCHEMA, FUNCTION_CATALOG, compileFilter, validateExpression } from '../core/dsl/index';
import { fileUriToPath, isoWeek } from '../core/helpers';
import { getAllMetrics } from '../core/metric-engine';
import { harnessToToolProfile } from '../core/tool-profile';
import {
  createRuleFromMarkdown,
  evaluateRule,
  getAllRules,
  getRule,
  getRulePreviewStats,
  getRuleSource,
  updateRuleThresholds,
} from '../core/rule-engine';
import { getPersonalRulesDir, getRuleLayerInfo, loadAllMetricLayers, loadAllRuleLayers } from '../core/rule-loader';
import { parseRule } from '../core/rule-parser';
import { checkPipelineTrigger, executePipeline, parsePipeline, resolveInheritance } from '../core/rule-pipeline';
import { approve as approveTrust, getDefaultTrustStore, getPending } from '../core/rule-trust';
import type { ContextReviewFinding, ContextReviewResult, WorkspaceConfigHealth } from '../core/types';
import type { DateFilter, Session, SessionRequest } from '../core/types';
import {
  generateOfflineCodeComparison,
  generateOfflineDidYouKnow,
  generateOfflineLearningQuiz,
  generateOfflineLearningResources,
} from './learning-content';
import { generateSkillTemplate, triageSkillClusters, type OfflineSkillCluster } from './skill-finder-lite';
import {
  createPrivacyInventory,
  createRedactedExport,
  getPrivacySettingsFilePath,
  readPrivacySettings,
  writePrivacySettings,
} from './privacy';
import { getLocalViewStateFilePath, readPersistedViewState, writePersistedViewState } from './view-state-store';

export interface LocalResponse {
  statusCode: number;
  contentType: string;
  body: string;
}

export interface LocalServerOptions {
  core?: CorePublicApi;
  logsDirs?: string[];
  now?: () => number;
  viewStateFile?: string;
  privacySettingsFile?: string;
}

export interface LocalApp {
  routeLocalRequest(method: string, path: string, body?: string): Promise<LocalResponse>;
  createServer(): Server;
}

type LocalParsedState = AnalyzerInput & Pick<ParseResult, 'sessionSourceIndex'>;

const HEALTH_PAYLOAD = {
  status: 'ok',
  service: 'ai-engineer-coach-local',
  offline: true,
};

let localRuleLayersLoaded = false;
let localMetricLayersLoaded = false;

function ensureLocalRuleAssetsLoaded(): void {
  if (!localRuleLayersLoaded) {
    loadAllRuleLayers();
    localRuleLayersLoaded = true;
  }
  if (!localMetricLayersLoaded) {
    loadAllMetricLayers();
    localMetricLayersLoaded = true;
  }
}

const LOCAL_APP_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AI Engineering Coach</title>
  <link href="/dist/webview/styles.css" rel="stylesheet">
  <style>
    :root {
      --vscode-editor-background: #1e1e1e;
      --vscode-editor-foreground: #d4d4d4;
      --vscode-sideBar-background: #252526;
      --vscode-button-background: #0e639c;
      --vscode-button-foreground: #ffffff;
      --vscode-badge-background: #4d4d4d;
      --vscode-badge-foreground: #ffffff;
      --vscode-input-background: #3c3c3c;
      --vscode-input-foreground: #cccccc;
      --vscode-input-border: #3c3c3c;
      --vscode-list-hoverBackground: #2a2d2e;
      --vscode-focusBorder: #007fd4;
      --vscode-foreground: #cccccc;
      --vscode-descriptionForeground: #969696;
      --vscode-textLink-foreground: #3794ff;
      --vscode-charts-red: #f14c4c;
      --vscode-charts-green: #89d185;
      --vscode-charts-blue: #3794ff;
      --vscode-charts-yellow: #cca700;
      --vscode-charts-orange: #d18616;
      --vscode-charts-purple: #b180d7;
    }
    body { background: var(--vscode-editor-background); color: var(--vscode-editor-foreground); margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  </style>
</head>
<body>
  <div id="app">
    <nav id="sidebar">
      <ul class="nav-links">
        <li class="nav-group-header">Observe</li>
        <li><a href="#" data-page="dashboard" class="active"><span class="nav-icon">&#9632;</span> Dashboard</a></li>
        <li><a href="#" data-page="timeline"><span class="nav-icon">&#9472;</span> Timeline<span class="nav-badge" id="badge-sessions"></span></a></li>
        <li><a href="#" data-page="image-gallery"><span class="nav-icon">&#9633;</span> Coding Moments</a></li>
        <li class="nav-group-header">Measure</li>
        <li><a href="#" data-page="output"><span class="nav-icon">&#9650;</span> Output<span class="nav-badge" id="badge-output"></span></a></li>
        <li><a href="#" data-page="token-economy"><span class="nav-icon">&#8721;</span> Token Economy</a></li>
        <li><a href="#" data-page="patterns"><span class="nav-icon">&#9632;</span> Patterns</a></li>
        <li class="nav-group-header">Improve</li>
        <li><a href="#" data-page="anti-patterns"><span class="nav-icon">&#9888;</span> Anti-Patterns<span class="nav-badge" id="badge-antipatterns"></span></a></li>
        <li><a href="#" data-page="skills"><span class="nav-icon">&#9733;</span> Skill Finder<span class="nav-badge" id="badge-skills"></span></a></li>
        <li><a href="#" data-page="config-health"><span class="nav-icon">&#9670;</span> Context Health</a></li>
        <li><a href="#" data-page="level-up"><span class="nav-icon">&#9733;</span> Level Up</a></li>
        <li class="nav-group-header">Explore</li>
        <li><a href="#" data-page="data-explorer"><span class="nav-icon">&#9776;</span> Data Explorer</a></li>
        <li><a href="#" data-page="rule-playground"><span class="nav-icon">&#9881;</span> Rule Playground</a></li>
        <li class="nav-group-header">Privacy</li>
        <li><a href="#" data-page="privacy"><span class="nav-icon">&#9673;</span> Privacy</a></li>
      </ul>
      <div class="sidebar-filters">
        <div class="sidebar-filter">
          <label>Workspace</label>
          <div class="ws-toggle" id="ws-toggle">
            <button class="ws-toggle-btn active" data-ws="current">Current</button>
            <button class="ws-toggle-btn" data-ws="all">All</button>
          </div>
          <div class="combobox" id="ws-combobox">
            <input type="text" id="ws-filter-input" placeholder="Search workspaces..." autocomplete="off" />
            <div class="combobox-list" id="ws-filter-list"></div>
            <input type="hidden" id="ws-filter" />
          </div>
        </div>
        <div class="sidebar-filter">
          <label for="harness-filter">Harness</label>
          <select id="harness-filter"><option value="">All Harnesses</option></select>
        </div>
      </div>
    </nav>
    <main id="content"></main>
  </div>
  <script src="/dist/webview/app.js"></script>
</body>
</html>
`;

function send(res: ServerResponse, statusCode: number, contentType: string, body: string): void {
  res.writeHead(statusCode, {
    'content-type': contentType,
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}

function json(statusCode: number, payload: unknown): LocalResponse {
  return {
    statusCode,
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(payload),
  };
}

function createDashboardPayload(parsed: AnalyzerInput, core: CorePublicApi, filter?: DateFilter): Record<string, unknown> {
  const analyzer = core.analyzer.create(parsed);
  return {
    stats: analyzer.getStats(filter),
    dailyActivity: analyzer.getDailyActivity(filter),
    workspaceBreakdown: analyzer.getWorkspaceBreakdown(filter),
    harnessBreakdown: analyzer.getHarnessBreakdown(filter),
    antiPatterns: analyzer.getAntiPatterns(filter),
    codeProduction: analyzer.getCodeProduction(filter),
    workspaces: analyzer.getWorkspaces(),
    harnesses: analyzer.getHarnesses(),
  };
}

function parseBody(body?: string): unknown {
  if (!body) {
    return {};
  }
  return JSON.parse(body) as unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function getStringArray(value: unknown, limit = 5): string[] {
  return Array.isArray(value) ? value.filter(isString).slice(0, limit) : [];
}

function getObjectKeys(value: unknown): string[] {
  return isRecord(value) ? Object.keys(value) : [];
}

function validateDateFilter(value: unknown): DateFilter | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const filter: DateFilter = {};
  if (isString(value.fromDate)) filter.fromDate = value.fromDate;
  if (isString(value.toDate)) filter.toDate = value.toDate;
  if (isString(value.workspaceId)) filter.workspaceId = value.workspaceId;
  else if (isString(value.workspace)) filter.workspaceId = value.workspace;
  if (isString(value.harness)) filter.harness = value.harness;
  if (value.toolProfile === 'codex' || value.toolProfile === 'claude' || value.toolProfile === 'copilot' || value.toolProfile === 'opencode' || value.toolProfile === 'mixed') {
    filter.toolProfile = value.toolProfile;
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

function validateTokenEconomyFilter(value: unknown): TokenEconomyDashboardFilter | undefined {
  const filter: TokenEconomyDashboardFilter = validateDateFilter(value) ?? {};
  if (isRecord(value)) {
    if (isString(value.model)) filter.model = value.model;
    if (isString(value.workType)) filter.workType = value.workType;
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

function readJsonRecord(filePath: string): Record<string, unknown> | undefined {
  try {
    const content = readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(content) as unknown;
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function resolveWorkspaceRoot(workspacePath: string): string | null {
  const wsJson = join(workspacePath, 'workspace.json');
  const jsonData = readJsonRecord(wsJson);
  if (jsonData) {
    const raw = isString(jsonData.folder) ? jsonData.folder : isString(jsonData.workspace) ? jsonData.workspace : '';
    const decoded = fileUriToPath(raw).replace(/\/+$/, '');
    if (decoded && existsSync(decoded)) return decoded;
  }

  const wsYaml = join(workspacePath, 'workspace.yaml');
  try {
    const yamlText = readFileSync(wsYaml, 'utf-8');
    const folderMatch = yamlText.match(/folder:\s*['"]?([^'"\n]+)/);
    if (folderMatch) {
      const decoded = fileUriToPath(folderMatch[1]).replace(/\/+$/, '');
      if (existsSync(decoded)) return decoded;
    }
  } catch {
    // Ignore and fall through.
  }

  return existsSync(join(workspacePath, 'package.json')) ? workspacePath : null;
}

function getWorkspaceDeps(parsed: LocalParsedState, limit: number): { deps: { workspace: string; dependencies: string[]; devDependencies: string[] }[] } {
  const wsActivity = new Map<string, number>();
  for (const session of parsed.sessions) {
    const existing = wsActivity.get(session.workspaceId) || 0;
    const ts = session.lastMessageDate || session.creationDate || 0;
    if (ts > existing) wsActivity.set(session.workspaceId, ts);
  }

  const deps: { workspace: string; dependencies: string[]; devDependencies: string[] }[] = [];
  const roots = [...parsed.workspaces.values()]
    .map(workspace => {
      const rootPath = resolveWorkspaceRoot(workspace.path);
      return rootPath ? { workspaceId: workspace.id, workspaceName: workspace.name, rootPath } : null;
    })
    .filter((entry): entry is { workspaceId: string; workspaceName: string; rootPath: string } => entry !== null)
    .sort((a, b) => (wsActivity.get(b.workspaceId) || 0) - (wsActivity.get(a.workspaceId) || 0))
    .slice(0, limit);

  for (const workspace of roots) {
    const pkg = readJsonRecord(join(workspace.rootPath, 'package.json'));
    if (!pkg) continue;
    deps.push({
      workspace: workspace.workspaceName,
      dependencies: getObjectKeys(pkg.dependencies),
      devDependencies: getObjectKeys(pkg.devDependencies),
    });
  }

  return { deps };
}

function toRow(value: Session | SessionRequest): Record<string, unknown> {
  return value as unknown as Record<string, unknown>;
}

function toDisplayText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function firstNonEmptyText(...values: unknown[]): string {
  for (const value of values) {
    const text = toDisplayText(value);
    if (text) return text;
  }
  return '';
}

function pickRows(scope: string, requests: SessionRequest[], sessions: Session[]): Record<string, unknown>[] {
  return (scope === 'sessions' || scope === 'session' ? sessions : requests) as unknown as Record<string, unknown>[];
}

function localSkipIdeDetectors(filter?: DateFilter): boolean {
  return !!(filter?.harness && !filter.harness.startsWith('Local Agent') && filter.harness !== 'Xcode');
}

function ruleSummary(rule: ReturnType<typeof getAllRules>[number]): Record<string, unknown> {
  return {
    id: rule.id,
    name: rule.name,
    group: rule.group,
    severity: rule.severity,
    scope: rule.scope,
    requiresIdeContext: rule.requiresIdeContext,
    description: rule.descriptionTemplate
      ? rule.descriptionTemplate.replaceAll(/\{\{[^}]+\}/g, '...').substring(0, 200)
      : rule.name,
    descriptionTemplate: rule.descriptionTemplate,
    suggestionTemplate: rule.suggestionTemplate,
    exampleTemplate: rule.exampleTemplate,
    thresholds: rule.thresholds,
    tags: rule.tags,
    source: rule.source,
    sourceFilePath: rule.sourceFilePath,
    version: rule.version,
    rawSource: '',
  };
}

function ruleEditorData(analyzer: Analyzer, params: unknown): unknown {
  const filter = validateDateFilter(params);
  const reqs = analyzer.filterRequests(filter);
  const sessions = analyzer.filterSessions(filter);
  const skipIde = localSkipIdeDetectors(filter);
  const detectorResults = runDetectors(reqs, sessions, skipIde);
  const emissions = runEmitters(reqs, sessions, skipIde);
  const previews = getRulePreviewStats(reqs, sessions, skipIde, detectorResults, emissions);
  const rules = getAllRules().map(ruleSummary);

  const weekBuckets = new Map<string, SessionRequest[]>();
  for (const request of reqs) {
    if (!request.timestamp) continue;
    const week = isoWeek(new Date(request.timestamp));
    if (!weekBuckets.has(week)) weekBuckets.set(week, []);
    weekBuckets.get(week)!.push(request);
  }
  const sortedWeeks = Array.from(weekBuckets.keys()).sort().slice(-8);
  const dateHistograms: Record<string, { labels: string[]; counts: number[] }> = {};
  if (sortedWeeks.length >= 2) {
    const weekEmissions = new Map<string, Map<string, number>>();
    for (const week of sortedWeeks) {
      const counts = new Map<string, number>();
      for (const [ruleId, emission] of runEmitters(weekBuckets.get(week) || [], sessions, skipIde)) {
        counts.set(ruleId, emission.count);
      }
      weekEmissions.set(week, counts);
    }
    for (const rule of rules) {
      const ruleId = String(rule.id);
      dateHistograms[ruleId] = { labels: sortedWeeks, counts: sortedWeeks.map(week => weekEmissions.get(week)?.get(ruleId) ?? 0) };
    }
  }

  return {
    rules,
    previews,
    layers: getRuleLayerInfo(),
    dateHistograms,
    pending: getPending().map(pending => ({
      filePath: pending.filePath,
      layer: pending.layer,
      kind: pending.kind,
    })),
  };
}

function rulePreview(analyzer: Analyzer, params: unknown): unknown {
  const ruleId = isRecord(params) && isString(params.ruleId) ? params.ruleId : '';
  const rule = getRule(ruleId);
  if (!rule) {
    return { ruleId, triggered: false, occurrences: 0, total: 0, pct: 0, severity: 'low', group: 'prompt-quality', previewDescription: 'Rule not found.', previewExamples: [] };
  }
  const filter = validateDateFilter(params);
  const reqs = analyzer.filterRequests(filter);
  const sessions = analyzer.filterSessions(filter);
  const skipIde = localSkipIdeDetectors(filter);
  const detectorResults = runDetectors(reqs, sessions, skipIde);
  const emissions = runEmitters(reqs, sessions, skipIde);
  return getRulePreviewStats(reqs, sessions, skipIde, detectorResults, emissions)
    .find(preview => preview.ruleId === ruleId)
    || { ruleId, triggered: false, occurrences: 0, total: 0, pct: 0, severity: rule.severity, group: rule.group, previewDescription: 'No data.', previewExamples: [] };
}

async function saveRule(params: unknown): Promise<unknown> {
  const markdown = isRecord(params) && isString(params.markdown) ? params.markdown : '';
  const ruleId = isRecord(params) && isString(params.ruleId) ? params.ruleId : '';
  if (!markdown.trim()) return { ok: false };

  const parsed = parseRule(markdown);
  if (!parsed) return { ok: false };

  let filePath = '';
  if (ruleId) {
    const existing = getRule(ruleId);
    if (existing?.sourceFilePath && (existing.source === 'personal' || existing.source === 'project')) {
      filePath = existing.sourceFilePath;
    }
  }

  if (!filePath) {
    const dir = getPersonalRulesDir();
    mkdirSync(dir, { recursive: true });
    const safeId = parsed.id.replaceAll(/[^a-zA-Z0-9_-]+/g, '-').replaceAll(/^-|-$/g, '') || 'custom-rule';
    filePath = join(dir, `${safeId}.md`);
  }

  try {
    writeFileSync(filePath, markdown, 'utf-8');
    const store = getDefaultTrustStore();
    if (store) await approveTrust(store, filePath, markdown);
    const rule = createRuleFromMarkdown(markdown);
    if (rule) rule.sourceFilePath = filePath;
    return { ok: !!rule, filePath };
  } catch (error) {
    return { ok: false, error: `Failed to write ${filePath}: ${String(error)}` };
  }
}

function updateRuleThreshold(params: unknown): unknown {
  if (!isRecord(params) || !isString(params.ruleId) || !isString(params.key) || !isNumber(params.value)) {
    return { ok: false };
  }
  return { ok: !!updateRuleThresholds(params.ruleId, { [params.key]: params.value }) };
}

function testRuleLive(analyzer: Analyzer, params: unknown): unknown {
  const markdown = isRecord(params) && isString(params.markdown) ? params.markdown : '';
  if (!markdown.trim()) {
    return { ok: false, triggered: false, occurrences: 0, total: 0, pct: '0%', severity: 'low', description: '', suggestion: '', examples: [], error: 'No rule markdown provided' };
  }
  try {
    const rule = parseRule(markdown);
    if (!rule) {
      return { ok: false, triggered: false, occurrences: 0, total: 0, pct: '0%', severity: 'low', description: '', suggestion: '', examples: [], error: 'Failed to parse rule. Check frontmatter and detection logic.' };
    }
    rule.source = 'personal';
    const filter = isRecord(params) && isRecord(params.filter) ? validateDateFilter(params.filter) : undefined;
    const reqs = analyzer.filterRequests(filter);
    const sessions = analyzer.filterSessions(filter);
    const resolved = resolveInheritance(rule);
    const pipeline = parsePipeline(resolved);
    const emission = executePipeline(pipeline, resolved, { reqs, sessions, skipIdeDetectors: false });
    const triggered = checkPipelineTrigger(pipeline, emission, resolved);
    const evalResult = evaluateRule(resolved, triggered ? emission : null);
    return {
      ok: true,
      triggered,
      occurrences: emission.count,
      total: emission.total,
      pct: emission.total > 0 ? `${(emission.count / emission.total * 100).toFixed(0)}%` : '0%',
      severity: evalResult.severity,
      description: evalResult.description,
      suggestion: evalResult.suggestion,
      examples: emission.examples.slice(0, 5),
    };
  } catch (error) {
    return { ok: false, triggered: false, occurrences: 0, total: 0, pct: '0%', severity: 'low', description: '', suggestion: '', examples: [], error: error instanceof Error ? error.message : String(error) };
  }
}

function evaluateDslExpression(analyzer: Analyzer, params: unknown): unknown {
  if (!isRecord(params)) return { error: 'Invalid expression request' };
  const expr = isString(params.expr) ? params.expr : '';
  const scope = isString(params.scope) ? params.scope : 'requests';
  if (!expr.trim()) return { error: 'Empty expression' };

  const validationError = validateExpression(expr);
  if (validationError) return { error: validationError };

  try {
    const filter = isRecord(params.filter) ? validateDateFilter(params.filter) : undefined;
    const reqs = analyzer.filterRequests(filter);
    const sessions = analyzer.filterSessions(filter);
    const matched = pickRows(scope, reqs, sessions).filter(compileFilter(expr));
    const total = pickRows(scope, reqs, sessions).length;
    return {
      matched: matched.length,
      total,
      ratio: total > 0 ? Math.round((matched.length / total) * 1000) / 10 : 0,
      examples: matched.slice(0, 5).map(row => firstNonEmptyText(row.messageText, row.workspaceName, row.sessionId).substring(0, 100)),
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

function grade(score: number): ContextReviewResult['overallGrade'] {
  if (score >= 90) return 'A';
  if (score >= 75) return 'B';
  if (score >= 60) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

function staticContextReview(workspace: WorkspaceConfigHealth): ContextReviewResult {
  const findings: ContextReviewFinding[] = [];
  if (workspace.configFiles.length === 0) {
    findings.push({
      category: 'completeness',
      severity: 'critical',
      file: workspace.rootPath,
      finding: 'No context instruction files found for this workspace.',
      suggestion: 'Add the context entry point for this workspace tool profile with project conventions and verification steps.',
    });
  }
  for (const file of workspace.configFiles) {
    if (file.markdownIssues.length > 0) {
      findings.push({
        category: 'structure',
        severity: 'warning',
        file: file.relativePath,
        finding: file.markdownIssues[0],
        suggestion: 'Fix markdown structure so agents can scan instructions reliably.',
      });
    }
    if (file.sizeVerdict === 'oversized') {
      findings.push({
        category: 'actionability',
        severity: 'warning',
        file: file.relativePath,
        finding: 'Context file is large enough to dilute important instructions.',
        suggestion: 'Keep always-loaded context concise and link to deeper docs for details.',
      });
    }
  }
  if (workspace.staleContext) {
    findings.push({
      category: 'staleness',
      severity: 'warning',
      file: workspace.rootPath,
      finding: workspace.staleDays == null ? 'Context files appear stale.' : `Context files appear ${workspace.staleDays} days stale.`,
      suggestion: 'Update instructions when project structure, APIs, or verification commands change.',
    });
  }
  if (findings.length === 0) {
    findings.push({
      category: 'clarity',
      severity: 'good',
      file: workspace.rootPath,
      finding: 'Workspace has current context files and no structural issues detected by local analysis.',
      suggestion: 'Keep context focused on durable project conventions and verification commands.',
    });
  }

  const overallScore = Math.round((workspace.progressiveDisclosureScore + workspace.instructionQualityScore) / 2);
  return {
    workspaceId: workspace.workspaceId,
    workspaceName: workspace.workspaceName,
    overallGrade: grade(overallScore),
    overallScore,
    categoryScores: {
      clarity: workspace.hasInstructions ? 80 : 40,
      specificity: workspace.instructionQualityScore,
      structure: findings.some(finding => finding.category === 'structure') ? 55 : 85,
      completeness: workspace.configFiles.length > 0 ? 80 : 25,
      staleness: workspace.staleContext ? 50 : 90,
      redundancy: 80,
      actionability: workspace.progressiveDisclosureScore,
    },
    findings,
    summary: `Local static review based on ${workspace.configFiles.length} context file(s), instruction quality, disclosure score, and staleness.`,
  };
}

function fallbackWorkspaceHealth(analyzer: Analyzer): WorkspaceConfigHealth[] {
  const grouped = new Map<string, Session[]>();
  for (const session of analyzer.filterSessions()) {
    const key = session.workspaceId || session.workspaceName || 'workspace';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(session);
  }
  return [...grouped.entries()].map(([workspaceId, sessions]) => {
    const workspaceName = sessions[0]?.workspaceName || workspaceId || 'Workspace';
    const requests = sessions.flatMap(session => session.requests);
    const toolProfile = harnessToToolProfile(sessions[0]?.harness || '') ?? 'codex';
    return {
      workspaceId,
      workspaceName,
      rootPath: '',
      harness: sessions[0]?.harness || '',
      toolProfile,
      activeToolProfiles: [toolProfile],
      configFiles: [],
      hasInstructions: requests.some(request => request.customInstructions.length > 0),
      hasPrompts: false,
      hasAgents: requests.some(request => request.agentName !== ''),
      hasSkills: requests.some(request => request.skillsUsed.length > 0),
      hasHooks: false,
      progressiveDisclosureScore: 0,
      instructionQualityScore: 0,
      hookCoverage: null,
      suggestions: [`Add ${toolProfile === 'claude' ? 'CLAUDE.md' : toolProfile === 'copilot' ? '.github/copilot-instructions.md' : 'AGENTS.md'} so static context health can inspect project guidance.`],
      sessionCount: sessions.length,
      requestCount: requests.length,
      lastActivity: sessions.reduce<number | null>((latest, session) => {
        if (session.lastMessageDate == null) return latest;
        if (latest == null) return session.lastMessageDate;
        return Math.max(latest, session.lastMessageDate);
      }, null),
      staleContext: false,
      staleDays: null,
    };
  });
}

function buildNumericHistogram(sorted: number[], buckets: number): { label: string; count: number }[] {
  if (sorted.length === 0) return [];
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  if (min === max) return [{ label: String(min), count: sorted.length }];

  const step = (max - min) / buckets;
  const bins: { label: string; count: number }[] = [];
  for (let i = 0; i < buckets; i++) {
    const lo = min + i * step;
    const hi = i === buckets - 1 ? max + 1 : min + (i + 1) * step;
    const count = sorted.filter(v => v >= lo && v < hi).length;
    bins.push({ label: `${Math.round(lo)}-${Math.round(hi)}`, count });
  }
  return bins;
}

function dataExplorerFields(analyzer: Analyzer, params: unknown): unknown {
  const filter = validateDateFilter(params);
  const requests = analyzer.filterRequests(filter);
  const sessions = analyzer.filterSessions(filter);

  const fields = FIELD_SCHEMA.map(field => {
    const rows = field.scope === 'session' ? sessions.map(toRow) : requests.map(toRow);
    const values = rows.map(row => row[field.name]).filter(v => v !== null && v !== undefined && v !== '' && v !== 0);
    const total = rows.length;
    return {
      ...field,
      nonEmpty: values.length,
      total,
      fillRate: total > 0 ? Math.round((values.length / total) * 100) : 0,
    };
  });

  return { fields, requestCount: requests.length, sessionCount: sessions.length };
}

function dataExplorerDetail(analyzer: Analyzer, params: unknown): unknown {
  if (!isRecord(params) || !isString(params.field)) {
    return { error: 'No field specified' };
  }

  const field = FIELD_SCHEMA.find(item => item.name === params.field);
  if (!field) {
    return { error: `Unknown field: ${params.field}` };
  }

  const filter = validateDateFilter(params.filter);
  const requests = analyzer.filterRequests(filter);
  const sessions = analyzer.filterSessions(filter);
  const rows = field.scope === 'session' ? sessions.map(toRow) : requests.map(toRow);
  const values = rows.map(row => row[field.name]).filter(v => v !== null && v !== undefined);

  if (field.type === 'number' || field.type === 'number | null') {
    const nums = values.map(v => typeof v === 'number' ? v : 0).filter(n => !Number.isNaN(n)).sort((a, b) => a - b);
    return {
      field,
      count: nums.length,
      stats: nums.length > 0 ? {
        min: nums[0],
        max: nums[nums.length - 1],
        avg: Math.round(nums.reduce((sum, n) => sum + n, 0) / nums.length * 10) / 10,
        p25: nums[Math.floor(nums.length * 0.25)],
        p50: nums[Math.floor(nums.length * 0.50)],
        p75: nums[Math.floor(nums.length * 0.75)],
      } : null,
      histogram: buildNumericHistogram(nums, 10),
    };
  }

  if (field.type === 'boolean') {
    const trueCount = values.filter(v => v === true).length;
    return {
      field,
      count: values.length,
      trueCount,
      falseCount: values.length - trueCount,
      trueRate: values.length > 0 ? Math.round((trueCount / values.length) * 1000) / 10 : 0,
    };
  }

  if (field.type === 'string') {
    const freqMap = new Map<string, number>();
    for (const value of values) {
      const text = toDisplayText(value);
      if (!text) continue;
      freqMap.set(text, (freqMap.get(text) || 0) + 1);
    }
    const topValues = [...freqMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([value, count]) => ({ value, count, pct: Math.round((count / values.length) * 1000) / 10 }));
    return { field, count: values.length, uniqueCount: freqMap.size, topValues };
  }

  if (field.type === 'string[]' || field.type === 'object[]') {
    const lengths = values.map(v => Array.isArray(v) ? v.length : 0);
    const avgLength = lengths.length > 0 ? Math.round(lengths.reduce((sum, n) => sum + n, 0) / lengths.length * 10) / 10 : 0;
    const emptyCount = lengths.filter(length => length === 0).length;
    return {
      field,
      count: values.length,
      avgLength,
      emptyCount,
      emptyRate: values.length > 0 ? Math.round((emptyCount / values.length) * 1000) / 10 : 0,
    };
  }

  return { field, count: values.length };
}

function offlineSkillClusters(params: unknown): OfflineSkillCluster[] {
  if (!isRecord(params) || !Array.isArray(params.clusters)) {
    return [];
  }
  return params.clusters.slice(0, 50).map((cluster, index) => {
    const entry = isRecord(cluster) ? cluster : {};
    return {
      id: isString(entry.id) ? entry.id : `wf-${index}`,
      label: isString(entry.label) ? entry.label : '',
      occurrences: isNumber(entry.occurrences) ? entry.occurrences : 0,
      sessions: isNumber(entry.sessions) ? entry.sessions : 0,
      cancelRate: isNumber(entry.cancelRate) ? entry.cancelRate : 0,
      avgCorrectionTurns: isNumber(entry.avgCorrectionTurns) ? entry.avgCorrectionTurns : 0,
      examples: getStringArray(entry.examples),
    };
  }).filter(cluster => cluster.label);
}

async function rpcData(
  method: string,
  analyzer: Analyzer,
  parsed: LocalParsedState,
  payload: Record<string, unknown>,
  params: unknown,
  core: CorePublicApi,
): Promise<unknown> {
  const filter = validateDateFilter(params);
  switch (method) {
    case 'getStats': return payload.stats;
    case 'getDailyActivity': return payload.dailyActivity;
    case 'getWorkspaceBreakdown': return payload.workspaceBreakdown;
    case 'getHarnessBreakdown': return payload.harnessBreakdown;
    case 'getAntiPatterns': return payload.antiPatterns;
    case 'getCodeProduction': return payload.codeProduction;
    case 'getWorkspaces': return payload.workspaces;
    case 'getHarnesses': return payload.harnesses;
    case 'getHeatmap': return analyzer.getHeatmap(filter);
    case 'getWorkLifeBalance': return analyzer.getWorkLifeBalance(filter);
    case 'getCalendarActivity': return analyzer.getCalendarActivity(filter);
    case 'getProjectOverview': return analyzer.getProjectOverview(filter);
    case 'getImageGallery': return analyzer.getImageGallery(filter);
    case 'getSessionImages': {
      const sessionId = isRecord(params) && isString(params.sessionId) ? params.sessionId : '';
      const requestId = isRecord(params) && isString(params.requestId) ? params.requestId : '';
      if (!sessionId || !requestId) return { images: [] };
      const source = parsed.sessionSourceIndex.get(sessionId);
      if (!source) return { images: [] };
      return { images: extractSessionImages(source.filePath, requestId) };
    }
    case 'getWorkflowOptimization': return analyzer.getWorkflowOptimization(filter);
    case 'getFlowState': return analyzer.getFlowState(filter);
    case 'getHourlyDistribution': return analyzer.getHourlyDistribution(filter);
    case 'getConsumption': return analyzer.getConsumption(filter);
    case 'getTokenEconomyDashboard': {
      const ledger = analyzer.getTokenEconomyLedger({ fullPromptPersistence: false });
      const savingsReport = analyzer.getTokenEconomySavingsReport({ allowPromptTextAnalysis: false, fullPromptPersistence: false });
      return createTokenEconomyDashboard(ledger, savingsReport, validateTokenEconomyFilter(params));
    }
    case 'getWorkspaceDeps':
      return getWorkspaceDeps(parsed, isRecord(params) && isNumber(params.limit) ? Math.min(params.limit, 20) : 10);
    case 'generateLearningQuiz':
      return { questions: generateOfflineLearningQuiz({
        languages: isRecord(params) ? getStringArray(params.languages, 10) : [],
        topics: isRecord(params) ? getStringArray(params.topics, 10) : [],
        focusSkills: isRecord(params) ? getStringArray(params.focusSkills, 10) : [],
        difficulty: isRecord(params) && isString(params.difficulty) ? params.difficulty : 'medium',
        packageDeps: isRecord(params) ? getStringArray(params.packageDeps, 30) : [],
        solvedSamples: isRecord(params) ? getStringArray(params.solvedSamples, 50) : [],
        failedSamples: isRecord(params) ? getStringArray(params.failedSamples, 50) : [],
      }) };
    case 'generateLearningResources':
      return { resources: generateOfflineLearningResources({
        languages: isRecord(params) ? getStringArray(params.languages, 10) : [],
        gaps: isRecord(params) ? getStringArray(params.gaps, 10) : [],
        focusConcepts: isRecord(params) ? getStringArray(params.focusConcepts, 10) : [],
        packageDeps: isRecord(params) ? getStringArray(params.packageDeps, 30) : [],
        workspaces: isRecord(params) ? getStringArray(params.workspaces, 10) : [],
      }) };
    case 'generateCodeComparison':
      return { rounds: generateOfflineCodeComparison({
        languages: isRecord(params) ? getStringArray(params.languages, 10) : [],
        packageDeps: isRecord(params) ? getStringArray(params.packageDeps, 30) : [],
        difficulty: isRecord(params) && isString(params.difficulty) ? params.difficulty : 'medium',
        seenTopics: isRecord(params) ? getStringArray(params.seenTopics, 20) : [],
      }) };
    case 'generateDidYouKnow':
      return { facts: generateOfflineDidYouKnow({
        languages: isRecord(params) ? getStringArray(params.languages, 10) : [],
        packageDeps: isRecord(params) ? getStringArray(params.packageDeps, 30) : [],
        workspaces: isRecord(params) ? getStringArray(params.workspaces, 10) : [],
        seenFacts: isRecord(params) ? getStringArray(params.seenFacts, 30) : [],
      }) };
    case 'triageSkills': return triageSkillClusters(offlineSkillClusters(params));
    case 'generateSkillContent':
      return generateSkillTemplate({
        label: isRecord(params) && isString(params.label) ? params.label : 'Skill',
        pattern: isRecord(params) && isString(params.pattern) ? params.pattern : '',
        occurrences: isRecord(params) && isNumber(params.occurrences) ? params.occurrences : 0,
        sessions: isRecord(params) && isNumber(params.sessions) ? params.sessions : 0,
        examples: isRecord(params) ? getStringArray(params.examples) : [],
        skillDraft: isRecord(params) && isString(params.skillDraft) ? params.skillDraft : '',
      });
    case 'getConfigHealth': return analyzer.getConfigHealth(filter);
    case 'getContextManagement': return analyzer.getContextManagement(
      isRecord(params) && isRecord(params.filter) ? validateDateFilter(params.filter) : filter,
    );
    case 'getWorkspaceContextSessions': {
      const workspaceId = isRecord(params) && isString(params.workspaceId) ? params.workspaceId : '';
      if (!workspaceId) {
        return {
          workspaceName: '',
          estimatedContextWindow: 0,
          thresholds: { optimalUtilization: 0, limitedUtilization: 0, adaptive: false, sampleSize: 0 },
          sessions: [],
        };
      }
      return analyzer.getWorkspaceContextSessions(
        workspaceId,
        isRecord(params) && isRecord(params.filter) ? validateDateFilter(params.filter) : undefined,
      );
    }
    case 'getContextRangeAvailability': return analyzer.getContextRangeAvailability(
      isRecord(params) && isRecord(params.filter) ? validateDateFilter(params.filter) : filter,
    );
    case 'getDayTimeline': return analyzer.getDayTimeline(
      isRecord(params) && isString(params.date) ? params.date : undefined,
      isRecord(params) && isString(params.mode) ? params.mode : undefined,
      isRecord(params) ? validateDateFilter(params.filter) : undefined,
    );
    case 'getSessions': return analyzer.getSessions(
      isRecord(params) && isNumber(params.page) ? params.page : 1,
      isRecord(params) && isNumber(params.pageSize) ? Math.min(params.pageSize, 100) : 20,
      isRecord(params) ? validateDateFilter(params.filter) : undefined,
      isRecord(params) && isString(params.search) ? params.search : undefined,
    );
    case 'getSessionDetail': {
      const sessionId = isRecord(params) && isString(params.sessionId) ? params.sessionId : '';
      return sessionId ? analyzer.getSessionDetail(sessionId) : null;
    }
    case 'getRuleEditor': return ruleEditorData(analyzer, params);
    case 'getRulePreview': return rulePreview(analyzer, params);
    case 'getRuleSource': {
      const ruleId = isRecord(params) && isString(params.ruleId) ? params.ruleId : '';
      return { source: getRuleSource(ruleId) || '' };
    }
    case 'saveRule': return saveRule(params);
    case 'updateRuleThreshold': return updateRuleThreshold(params);
    case 'reviewLocalRules': return { ok: true };
    case 'generateRule':
    case 'compileNlRule': {
      const prompt = isRecord(params) && isString(params.prompt) ? params.prompt : '';
      if (!prompt.trim()) return { error: 'Empty prompt' };
      const result = await core.rules.compileNaturalLanguageRule(prompt, {
        group: isRecord(params) && isString(params.group) ? params.group : undefined,
        severity: isRecord(params) && isString(params.severity) ? params.severity : undefined,
        scope: isRecord(params) && isString(params.scope) ? params.scope : undefined,
      });
      return method === 'generateRule'
        ? { markdown: result.markdown }
        : { markdown: result.markdown, valid: !!result.rule, usedLlm: result.usedLlm, notes: result.notes };
    }
    case 'testRuleLive': return testRuleLive(analyzer, params);
    case 'explainOccurrence': return {
      ok: false,
      explanation: '',
      error: 'Explanation requires an online or IDE LLM provider and is disabled in the local MVP.',
    };
    case 'getFieldSchema': return { fields: FIELD_SCHEMA };
    case 'getFunctionCatalog': return { functions: FUNCTION_CATALOG };
    case 'getMetricList': return { metrics: getAllMetrics().map(metric => ({
      id: metric.id,
      name: metric.name,
      scope: metric.scope,
      tags: metric.tags,
      filterExpr: metric.filterExpr,
      aggregationExpr: metric.aggregationExpr,
      source: metric.source,
    })) };
    case 'getParserCoverage': return analyzer.getParserCoverage();
    case 'getParserPreview': return analyzer.getParserPreview(
      isRecord(params) && isString(params.focusField) ? params.focusField : undefined,
    );
    case 'evaluateExpression': return evaluateDslExpression(analyzer, params);
    case 'reviewContextFiles': {
      const requestedIds = isRecord(params) && Array.isArray(params.workspaceIds)
        ? new Set(params.workspaceIds.filter(isString))
        : new Set<string>();
      const count = isRecord(params) && isNumber(params.count) ? params.count : 5;
      const configHealth = analyzer.getConfigHealth();
      const workspaces = configHealth.workspaces.length > 0 ? configHealth.workspaces : fallbackWorkspaceHealth(analyzer);
      const reviews = workspaces
        .filter(workspace => requestedIds.size === 0 || requestedIds.has(workspace.workspaceId))
        .slice(0, count)
        .map(staticContextReview);
      return { reviews };
    }
    case 'getDataExplorerFields': return dataExplorerFields(analyzer, params);
    case 'getDataExplorer': return dataExplorerDetail(analyzer, params);
    default: return undefined;
  }
}

function staticResponse(pathname: string): LocalResponse | null {
  if (!pathname.startsWith('/dist/webview/')) {
    return null;
  }

  const relative = normalize(pathname.slice('/dist/webview/'.length));
  if (relative.startsWith('..')) {
    return json(404, { error: 'not_found' });
  }

  const filePath = join(process.cwd(), 'dist', 'webview', relative);
  if (!existsSync(filePath)) {
    return json(404, { error: 'not_found' });
  }

  const contentType = relative.endsWith('.css')
    ? 'text/css; charset=utf-8'
    : relative.endsWith('.js')
      ? 'application/javascript; charset=utf-8'
      : 'application/octet-stream';
  return {
    statusCode: 200,
    contentType,
    body: '',
  };
}

export function createLocalApp(options: LocalServerOptions = {}): LocalApp {
  const core = options.core ?? createCorePublicApi();
  const now = options.now ?? Date.now;
  const viewStateFile = options.viewStateFile;
  const resolvedViewStateFile = viewStateFile ?? getLocalViewStateFilePath();
  const privacySettingsFile = options.privacySettingsFile ?? getPrivacySettingsFilePath();
  let parsed: LocalParsedState | null = null;
  let loadedAt: string | null = null;
  ensureLocalRuleAssetsLoaded();

  async function reload(): Promise<LocalResponse> {
    const logsDirs = options.logsDirs ?? core.parser.findLogsDirs();
    const { result } = await core.parser.parseAllLogsAsyncDetailed(logsDirs);
    parsed = result;
    loadedAt = new Date(now()).toISOString();

    const dashboard = createDashboardPayload(parsed, core);
    return json(200, {
      loadedAt,
      logsDirs,
      stats: dashboard.stats,
    });
  }

  function clearParsedState(): LocalResponse {
    core.parser.clearCache();
    parsed = null;
    loadedAt = null;
    return json(200, { cleared: true });
  }

  async function route(method: string, path: string, body?: string): Promise<LocalResponse> {
    const url = new URL(path, 'http://localhost');
    if (method === 'GET' && url.pathname === '/api/health') {
      return json(200, HEALTH_PAYLOAD);
    }

    if (method === 'POST' && url.pathname === '/api/reload') {
      return reload();
    }

    if (method === 'GET' && url.pathname === '/api/dashboard') {
      if (!parsed) {
        return json(409, { error: 'not_loaded' });
      }
      return json(200, {
        loadedAt,
        ...createDashboardPayload(parsed, core),
      });
    }

    if (method === 'POST' && url.pathname === '/api/rpc') {
      if (!parsed) {
        return json(409, { error: 'not_loaded' });
      }
      const request = parseBody(body) as { method?: unknown; params?: unknown };
      if (typeof request.method !== 'string') {
        return json(400, { error: 'invalid_rpc_method' });
      }
      const filter = validateDateFilter(request.params);
      const payload = createDashboardPayload(parsed, core, filter);
      const analyzer = core.analyzer.create(parsed);
      const data = await rpcData(request.method, analyzer, parsed, payload, request.params, core);
      return data === undefined
        ? json(404, { error: 'unknown_rpc_method' })
        : json(200, { data });
    }

    if (method === 'POST' && url.pathname === '/api/cache/clear') {
      return clearParsedState();
    }

    if (method === 'GET' && url.pathname === '/api/privacy/inventory') {
      const logsDirs = options.logsDirs ?? core.parser.findLogsDirs();
      const settings = readPrivacySettings(privacySettingsFile);
      return json(200, {
        inventory: createPrivacyInventory({
          logsDirs,
          viewStateFile: resolvedViewStateFile,
          settingsFile: privacySettingsFile,
          settings,
        }),
      });
    }

    if (method === 'GET' && url.pathname === '/api/privacy/settings') {
      return json(200, { settings: readPrivacySettings(privacySettingsFile) });
    }

    if (method === 'POST' && url.pathname === '/api/privacy/settings') {
      const request = parseBody(body);
      const settings = isRecord(request) && 'settings' in request ? request.settings : request;
      return json(200, { settings: writePrivacySettings(settings, privacySettingsFile) });
    }

    if (method === 'GET' && url.pathname === '/api/privacy/export') {
      if (!parsed) {
        return json(409, { error: 'not_loaded' });
      }
      return json(200, {
        export: createRedactedExport({
          sessions: parsed.sessions,
          settings: readPrivacySettings(privacySettingsFile),
          exportedAt: new Date(now()).toISOString(),
        }),
      });
    }

    if (method === 'GET' && url.pathname === '/api/view-state') {
      return json(200, { state: readPersistedViewState(viewStateFile) });
    }

    if (method === 'POST' && url.pathname === '/api/view-state') {
      const request = parseBody(body);
      const state = isRecord(request) && 'state' in request ? request.state : request;
      return json(200, { state: writePersistedViewState(state, viewStateFile) });
    }

    if (method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      return {
        statusCode: 200,
        contentType: 'text/html; charset=utf-8',
        body: LOCAL_APP_HTML,
      };
    }

    const staticFile = method === 'GET' ? staticResponse(url.pathname) : null;
    if (staticFile) {
      return staticFile;
    }

    return json(404, { error: 'not_found' });
  }

  function handleRequest(req: IncomingMessage, res: ServerResponse): void {
    const chunks: Buffer[] = [];
    req.on('data', chunk => chunks.push(Buffer.from(chunk)));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      void route(req.method ?? 'GET', req.url ?? '/', body)
        .then(response => {
          if (response.body === '' && req.url?.startsWith('/dist/webview/')) {
            const pathname = new URL(req.url, 'http://localhost').pathname;
            const relative = normalize(pathname.slice('/dist/webview/'.length));
            createReadStream(join(process.cwd(), 'dist', 'webview', relative))
              .on('error', () => send(res, 404, 'application/json; charset=utf-8', JSON.stringify({ error: 'not_found' })))
              .once('open', () => {
                res.writeHead(response.statusCode, {
                  'content-type': response.contentType,
                  'cache-control': 'no-store',
                });
              })
              .pipe(res);
            return;
          }
          send(res, response.statusCode, response.contentType, response.body);
        })
        .catch(error => {
          const message = error instanceof Error ? error.message : String(error);
          const response = json(500, { error: 'internal_error', message });
          send(res, response.statusCode, response.contentType, response.body);
        });
    });
  }

  return {
    routeLocalRequest: route,
    createServer() {
      return createServer(handleRequest);
    },
  };
}

export function routeLocalRequest(method: string, path: string, body?: string): Promise<LocalResponse> {
  const app = createLocalApp();
  return app.routeLocalRequest(method, path, body);
}

export function createLocalServer(options: LocalServerOptions = {}): Server {
  return createLocalApp(options).createServer();
}
