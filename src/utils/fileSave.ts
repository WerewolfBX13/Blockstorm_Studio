/**
 * Saves a text/JSON file to the user's device.
 * On native Capacitor mobile (Android/iOS), writes into Downloads/Blockstorm/
 * (falling back to Documents/Blockstorm/ on iOS). On web/Electron, triggers
 * a standard browser download.
 */
export interface SaveFileResult {
  savedPath: string;
  target: 'mobile_downloads' | 'mobile_documents' | 'browser';
}

interface CapacitorFilesystemPlugin {
  mkdir?: (opts: {
    path: string;
    directory: string;
    recursive?: boolean;
  }) => Promise<unknown>;
  writeFile?: (opts: {
    path: string;
    data: string;
    directory: string;
    encoding?: string;
    recursive?: boolean;
  }) => Promise<{ uri?: string } | void>;
}

function getCapacitorFilesystem(): CapacitorFilesystemPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { Filesystem?: CapacitorFilesystemPlugin };
    };
  }).Capacitor;
  if (!cap?.Plugins?.Filesystem?.writeFile) return null;
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) return null;
  return cap.Plugins.Filesystem;
}

export function triggerBrowserDownload(filename: string, content: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveTextFileToDevice(
  filename: string,
  content: string,
  mimeType = 'application/json'
): Promise<SaveFileResult> {
  const fs = getCapacitorFilesystem();
  if (fs && fs.writeFile) {
    const safeName = filename.replace(/[/\\]+/g, '_');
    // Try Android public Downloads/Blockstorm first
    const candidates: Array<{ dir: string; path: string; target: SaveFileResult['target'] }> = [
      { dir: 'EXTERNAL_STORAGE', path: `Download/Blockstorm/${safeName}`, target: 'mobile_downloads' },
      { dir: 'DOCUMENTS', path: `Blockstorm/${safeName}`, target: 'mobile_documents' },
    ];
    for (const c of candidates) {
      try {
        if (fs.mkdir) {
          const folder = c.path.slice(0, c.path.lastIndexOf('/'));
          await fs.mkdir({ path: folder, directory: c.dir, recursive: true }).catch(() => undefined);
        }
        await fs.writeFile({
          path: c.path,
          data: content,
          directory: c.dir,
          encoding: 'utf8',
          recursive: true,
        });
        return {
          savedPath: c.target === 'mobile_downloads' ? `Downloads/Blockstorm/${safeName}` : `Documents/Blockstorm/${safeName}`,
          target: c.target,
        };
      } catch {
        // Fallback to next candidate directory or browser download
      }
    }
  }

  triggerBrowserDownload(filename, content, mimeType);
  return { savedPath: filename, target: 'browser' };
}
