import * as vscode from 'vscode';
import { t } from './i18n';
import { registerSern } from './sern/terminal';
import { narrativeFor } from './narrative';
import { WorldLineManager } from './worldLineManager';
import { isWorldLineId, randomWorldLine, readWorldLine, WorldLine, WorldLineId } from './worldLines';
import { WorldLineView } from './worldLineView';

const narrativesShownKey = 'steinsGate.narrative.lastShownAt';

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const productIconTheme = 'steinsGateProductIcons';
  const productIconSetting = vscode.workspace.getConfiguration('workbench').inspect<string>('productIconTheme');
  if (productIconSetting && productIconSetting.globalValue === undefined && productIconSetting.workspaceValue === undefined && productIconSetting.workspaceFolderValue === undefined) {
    await vscode.workspace.getConfiguration('workbench').update('productIconTheme', productIconTheme, vscode.ConfigurationTarget.Global);
  }

  const manager = new WorldLineManager(context.globalState);
  await manager.initialize();

  const status = vscode.window.createStatusBarItem('steinsGate.divergence', vscode.StatusBarAlignment.Right, 20);
  status.command = 'steinsGate.showDivergenceMeter';
  const updateStatus = () => {
    const line = manager.current;
    status.text = `$(git-branch) ${line.name} | ${line.divergence.toFixed(6)}%`;
    status.tooltip = new vscode.MarkdownString(`**${t('{0} World Line', line.name)}**\n\n${t('Divergence')}: **${line.divergence.toFixed(6)}%**\n\n${line.description}\n\n${t('Click to view details and actions.')}`);
    status.color = new vscode.ThemeColor(line.id === 'alpha' ? 'charts.red' : line.id === 'beta' ? 'editorWarning.foreground' : 'charts.green');
    const config = vscode.workspace.getConfiguration('steinsGate');
    if (config.get<boolean>('worldLine.enabled', true) && config.get<boolean>('divergence.showInStatusBar', true)) status.show();
    else status.hide();
  };
  updateStatus();
  context.subscriptions.push(status, manager.onDidChange(updateStatus));

  const viewProvider = new WorldLineView(manager, context.extensionUri);
  context.subscriptions.push(viewProvider, vscode.window.registerWebviewViewProvider('steinsGate.worldLineView', viewProvider));

  registerSern(context, manager);

  const showDetails = (line: WorldLine) => {
    const isCurrent = line.id === manager.currentWorldLineId;
    const divergence = `◉ ${line.divergence.toFixed(6)}%`;
    return vscode.window.showQuickPick([
      { label: `$(pulse) ${line.name}${isCurrent ? `  (${t('Current')})` : ''}`, description: divergence, detail: line.description },
      { label: `$(eye) ${line.atmosphere}`, description: line.identity },
      { label: `$(list-selection) ${t('Other lines')}`, description: t('Take a look around'), action: 'browse' },
      { label: `$(git-branch) ${t('Switch line')}`, description: t('Changes right away'), action: 'change' },
      { label: `$(refresh) ${t('Try another line')}`, description: t('Let the signal choose'), action: 'randomize' },
      { label: `$(settings-gear) ${t('Settings')}`, description: t('Adjust the meter'), action: 'settings' }
    ], { title: t('Divergence'), placeHolder: `${line.name} | ${divergence}` }).then(async selected => {
      if (!selected || !('action' in selected)) return;
      if (selected.action === 'browse') await browseLines();
      if (selected.action === 'change') await changeLine();
      if (selected.action === 'randomize') await randomize();
      if (selected.action === 'settings') await vscode.commands.executeCommand('workbench.action.openSettings', 'steinsGate.divergence');
    });
  };

  const browseLines = async () => {
    const lines: WorldLineId[] = ['alpha', 'beta', 'steinsGate'];
    const selected = await vscode.window.showQuickPick(lines.map(id => {
      const line = requireLine(id, manager);
      return { label: line.name, description: `${line.divergence.toFixed(6)}%${id === manager.currentWorldLineId ? ` · ${t('Current')}` : ''}`, detail: `${line.description}  |  ${line.atmosphere}`, id };
    }), { title: t('Browse World Lines'), placeHolder: t('Select a line to view its details') });
    if (selected) await showDetails(requireLine(selected.id, manager));
  };

  const changeLine = async () => {
    const lines: WorldLineId[] = ['alpha', 'beta', 'steinsGate'];
    const selected = await vscode.window.showQuickPick(lines.map(id => {
      const line = requireLine(id, manager);
      return { label: line.name, description: `${line.divergence.toFixed(6)}%${id === manager.currentWorldLineId ? ` · ${t('Current')}` : ''}`, detail: line.description, id };
    }), { title: t('Change World Line'), placeHolder: t('Your selection applies immediately for this session') });
    if (selected && selected.id !== manager.currentWorldLineId) {
      await manager.set(selected.id, 'manual');
      void maybeNarrate(context, manager.currentWorldLineId);
    }
  };

  const randomize = async () => {
    await manager.set(randomWorldLine(), 'random');
    void maybeNarrate(context, manager.currentWorldLineId);
  };

  const changeLanguage = async () => {
    const choices = [
      { label: t('Automatic (VS Code)'), description: t('Follow the VS Code display language'), language: 'auto' },
      { label: t('English'), language: 'en' },
      { label: t('Português (Brasil)'), language: 'pt-br' },
      { label: t('Español'), language: 'es' }
    ] as const;
    const selected = await vscode.window.showQuickPick(choices, { title: t('Extension language') });
    if (!selected) return;
    await vscode.workspace.getConfiguration('steinsGate').update('language', selected.language, vscode.ConfigurationTarget.Global);
    updateStatus();
    viewProvider.refresh();
  };

  const useProductIcons = async () => {
    await vscode.workspace.getConfiguration('workbench').update('productIconTheme', productIconTheme, vscode.ConfigurationTarget.Global);
    void vscode.window.showInformationMessage(t('Steins;Gate Product Icons are active.'));
  };

  const showCurrent = () => showDetails(manager.current);
  const setDivergence = async () => {
    const id = manager.currentWorldLineId;
    if (id === 'steinsGate') {
      void vscode.window.showInformationMessage(t('STEINS GATE divergence is fixed at 1.048596%.'));
      return;
    }
    const key = id === 'alpha' ? 'customAlphaValue' : 'customBetaValue';
    const current = manager.current.divergence.toFixed(6);
    const value = await vscode.window.showInputBox({ title: t('Set {0} divergence', manager.current.name), value: current, prompt: t('Enter a number from 0 to 999.999999 (up to six decimal places).'), validateInput: input => {
      const n = Number(input);
      return input.trim() && Number.isFinite(n) && n >= 0 && n <= 999.999999 && /^\d+(\.\d{1,6})?$/.test(input.trim()) ? undefined : t('Enter a valid number with up to six decimal places.');
    } });
    if (value !== undefined) {
      await vscode.workspace.getConfiguration('steinsGate').update(`divergence.${key}`, Number(value), vscode.ConfigurationTarget.Global);
      updateStatus();
      void vscode.window.showInformationMessage(t('{0} divergence set to {1}%.', manager.current.name, Number(value).toFixed(6)));
    }
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('steinsGate.showCurrentWorldLine', showCurrent),
    vscode.commands.registerCommand('steinsGate.showDivergenceMeter', showCurrent),
    vscode.commands.registerCommand('steinsGate.showWorldLine', (id: unknown) => { if (isWorldLineId(id)) return showDetails(requireLine(id, manager)); }),
    vscode.commands.registerCommand('steinsGate.changeWorldLine', changeLine),
    vscode.commands.registerCommand('steinsGate.randomizeWorldLine', randomize),
    vscode.commands.registerCommand('steinsGate.setDivergenceValue', setDivergence),
    vscode.commands.registerCommand('steinsGate.changeLanguage', changeLanguage),
    vscode.commands.registerCommand('steinsGate.useProductIcons', useProductIcons),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('steinsGate')) {
        updateStatus();
        viewProvider.refresh();
      }
    })
  );

  if (vscode.workspace.getConfiguration('steinsGate').get<boolean>('worldLine.enabled', true)) {
    await maybeNarrate(context, manager.currentWorldLineId);
  }
}

function requireLine(id: WorldLineId, manager: WorldLineManager): WorldLine {
  return isWorldLineId(id) ? readWorldLine(id) : manager.current;
}

async function maybeNarrate(context: vscode.ExtensionContext, id: WorldLineId): Promise<void> {
  const config = vscode.workspace.getConfiguration('steinsGate');
  if (!config.get<boolean>('worldLine.enabled', true) || !config.get<boolean>('divergence.showNotifications', true)) return;
  const last = context.globalState.get<number>(narrativesShownKey, 0);
  if (Date.now() - last < 24 * 60 * 60 * 1000 || Math.random() >= 0.2) return;
  await context.globalState.update(narrativesShownKey, Date.now());
  void vscode.window.showInformationMessage(narrativeFor(id));
}

export function deactivate(): void {}
