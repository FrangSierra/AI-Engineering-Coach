/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See LICENSE in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

/**
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import { buildComparablePeriodFilters, summarizeScoreHistory } from './score-drilldown';

describe('score-drilldown helpers', () => {
  it('summarizes the latest score history point and delta', () => {
    const result = summarizeScoreHistory(
      ['2026-W18', '2026-W19', '2026-W20'],
      [62, 71, 78],
      { label: 'Current', value: 80 },
    );

    expect(result.current).toEqual({ label: '2026-W20', value: 78 });
    expect(result.previous).toEqual({ label: '2026-W19', value: 71 });
    expect(result.delta).toBe(7);
    expect(result.direction).toBe('improving');
    expect(result.history).toHaveLength(3);
  });

  it('falls back when no score history points exist', () => {
    const result = summarizeScoreHistory([], [], { label: 'Current', value: 44 });

    expect(result.current).toEqual({ label: 'Current', value: 44 });
    expect(result.previous).toBeNull();
    expect(result.delta).toBe(0);
    expect(result.direction).toBe('stable');
  });

  it('builds the previous comparable period from an explicit filter window', () => {
    const result = buildComparablePeriodFilters({
      fromDate: '2026-05-01',
      toDate: '2026-05-14',
      workspaceId: 'ws-1',
      harness: 'Codex',
      toolProfile: 'codex',
    });

    expect(result.current).toEqual({ fromDate: '2026-05-01', toDate: '2026-05-14' });
    expect(result.previous).toEqual({
      fromDate: '2026-04-17',
      toDate: '2026-04-30',
      workspaceId: 'ws-1',
      harness: 'Codex',
      toolProfile: 'codex',
    });
    expect(result.spanDays).toBe(14);
  });

  it('uses now when the current filter has no end date', () => {
    const result = buildComparablePeriodFilters(
      { fromDate: '2026-05-10', harness: 'Claude Code' },
      new Date('2026-05-22T12:00:00Z'),
    );

    expect(result.current).toEqual({ fromDate: '2026-05-10', toDate: '2026-05-22' });
    expect(result.previous).toEqual({
      fromDate: '2026-04-27',
      toDate: '2026-05-09',
      harness: 'Claude Code',
      workspaceId: undefined,
    });
    expect(result.spanDays).toBe(13);
  });
});
