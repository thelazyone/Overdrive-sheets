export type WorkspacePreferences = { tab: 'style' | 'decks' | 'charter' | 'alert'; type: 'character' | 'objective' | 'overdrive' | 'vessel' | 'squadron'; previewMode: 'card' | 'sheet'; consoleStyle: boolean };
export interface DesktopBridge {
  workspace(): Promise<WorkspacePreferences>;
  saveWorkspace(value: WorkspacePreferences): Promise<void>;
  open(): Promise<{ path: string; text: string } | null>;
  restore(): Promise<{ path: string; text: string } | null>;
  save(text: string, saveAs: boolean): Promise<string | null>;
  pickArtwork(): Promise<string | null>;
  readArtwork(path: string): Promise<string>;
  pdf(page?: number): Promise<string | null>;
  setDirty(dirty: boolean): void;
  useDocument(path: string | null): Promise<void>;
}
declare global { interface Window { overdriveDesktop?: DesktopBridge } }
export const desktop = window.overdriveDesktop;
