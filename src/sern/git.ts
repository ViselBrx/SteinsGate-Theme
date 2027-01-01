import * as vscode from 'vscode';

export interface GitChange {
  uri: vscode.Uri;
}

export interface GitCommit {
  hash: string;
  message: string;
  authorDate?: Date;
}

export interface GitRepository {
  rootUri: vscode.Uri;
  state: {
    HEAD?: { name?: string; ahead?: number; behind?: number; upstream?: { remote: string; name: string } };
    remotes: Array<{ name: string }>;
    indexChanges: GitChange[];
    workingTreeChanges: GitChange[];
    untrackedChanges?: GitChange[];
    mergeChanges?: GitChange[];
  };
  status(): Promise<void>;
  add(paths: string[]): Promise<void>;
  commit(message: string, options?: { all?: boolean | 'tracked' }): Promise<void>;
  push(remote?: string, branch?: string, setUpstream?: boolean): Promise<void>;
  pull(unshallow?: boolean): Promise<void>;
  log(options?: { maxEntries?: number }): Promise<GitCommit[]>;
}

interface GitApi {
  repositories: GitRepository[];
  getRepository(uri: vscode.Uri): GitRepository | null;
}

interface GitExtension {
  getAPI(version: 1): GitApi;
}

export async function getGitRepository(uri: vscode.Uri): Promise<GitRepository | undefined> {
  const extension = vscode.extensions.getExtension<GitExtension>('vscode.git');
  if (!extension) return undefined;
  const git = (extension.isActive ? extension.exports : await extension.activate()).getAPI(1);
  return git.getRepository(uri) ?? git.repositories.find(repository => repository.rootUri.toString() === uri.toString());
}