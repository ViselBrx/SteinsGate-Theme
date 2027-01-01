import * as vscode from 'vscode';
import { t } from './i18n';
import { randomInt } from 'crypto';

export type WorldLineId = 'alpha' | 'beta' | 'steinsGate';

export interface WorldLine {
  id: WorldLineId;
  name: string;
  description: string;
  atmosphere: string;
  identity: string;
  color: string;
  divergence: number;
}

function describe(id: WorldLineId): Omit<WorldLine, 'divergence'> {
  const lines: Record<WorldLineId, Omit<WorldLine, 'divergence'>> = {
    alpha: {
      id: 'alpha', name: 'ALPHA',
      description: t('Hard to tell where this will lead. Let’s take it one step at a time.'),
      atmosphere: t('A little tense, but manageable.'), identity: t('Red signals over charcoal'), color: '#d94a55'
    },
    beta: {
      id: 'beta', name: 'BETA',
      description: t('The past still weighs on this choice. Check it once more before moving on.'),
      atmosphere: t('Best to take a breath and look again.'), identity: t('Blue-black and dark wine'), color: '#a83d46'
    },
    steinsGate: {
      id: 'steinsGate', name: 'STEINS GATE',
      description: t('Things have settled. This time, there’s room to choose.'),
      atmosphere: t('Feels like we can breathe again.'), identity: t('Graphite with a little turquoise'), color: '#63c7bd'
    }
  };
  return lines[id];
}

export function readWorldLine(id: WorldLineId, config = vscode.workspace.getConfiguration('steinsGate')): WorldLine {
  const divergence = id === 'steinsGate' ? 1.048596 : config.get<number>(id === 'alpha' ? 'divergence.customAlphaValue' : 'divergence.customBetaValue', id === 'alpha' ? 1.130205 : 2.615074);
  return { ...describe(id), divergence: Number.isFinite(divergence) ? divergence : 0 };
}

export function randomWorldLine(random: () => number = () => randomInt(10_000) / 10_000): WorldLineId {
  const roll = random();
  if (roll < 0.475) return 'alpha';
  if (roll < 0.95) return 'beta';
  return 'steinsGate';
}

export function isWorldLineId(value: unknown): value is WorldLineId {
  return value === 'alpha' || value === 'beta' || value === 'steinsGate';
}
