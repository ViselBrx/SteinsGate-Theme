import { t } from './i18n';
import { WorldLineId } from './worldLines';

const messages: Record<WorldLineId, string[]> = {
  alpha: [
    'Instability does not decide the outcome. Move forward, one careful change at a time.',
    'Persistence can be calm and deliberate. Your next step may steady this reality.',
    'Even under pressure, attention to detail keeps this line moving.'
  ],
  beta: [
    'Choices leave marks. A careful review can keep a difficult path from repeating.',
    'Precision now can spare consequences later. Check the small details.',
    'Knowing the risks is an advantage. Choose with care.'
  ],
  steinsGate: [
    'For now, everything is where it belongs. Keep your own pace.',
    'This line leaves room to create in peace. Enjoy the freedom.',
    'Stability can be quiet. Continue when you are ready.'
  ]
};

export function narrativeFor(id: WorldLineId, random: () => number = Math.random): string {
  const options = messages[id];
  return t(options[Math.floor(random() * options.length)]);
}
