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

export interface SaveTextureResult {
  savedPath: string;
  target: 'pc_assets' | 'mobile_app_data' | 'browser';
}

interface DesktopBridge {
  saveTextureAsset?: (filename: string, dataUrl: string) => Promise<{ savedPath?: string }>;
}

function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { blockstormDesktop?: DesktopBridge }).blockstormDesktop;
  return bridge?.saveTextureAsset ? bridge : null;
}

function sanitizeTextureAssetName(rawName: string, mimeSubtype?: string): string {
  const leaf = rawName.split(/[/\\]+/).pop() || 'texture';
  const cleaned = leaf.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '') || 'texture';
  if (/\.(png|jpe?g|webp)$/i.test(cleaned)) {
    return cleaned;
  }
  const ext =
    mimeSubtype === 'jpeg' || mimeSubtype === 'jpg'
      ? '.jpg'
      : mimeSubtype === 'webp'
        ? '.webp'
        : '.png';
  return `${cleaned}${ext}`;
}

/**
 * Saves an imported texture image to:
 * - PC (Electron): `assets/<filename>` folder via IPC preload bridge
 * - Mobile (Capacitor): App Data (`DATA` directory, `textures/<filename>`)
 * - Plain Browser: keeps in-memory only (no download spam on import)
 */
export async function saveImportedTextureToDevice(
  filename: string,
  dataUrl: string
): Promise<SaveTextureResult> {
  const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,([A-Za-z0-9+/=]+)$/);
  const safeName = sanitizeTextureAssetName(filename, match?.[1]);

  const desktop = getDesktopBridge();
  if (desktop?.saveTextureAsset) {
    try {
      const res = await desktop.saveTextureAsset(safeName, dataUrl);
      return {
        savedPath: res?.savedPath || `assets/${safeName}`,
        target: 'pc_assets',
      };
    } catch {
      // Fall through if desktop bridge rejects
    }
  }

  const fs = getCapacitorFilesystem();
  if (fs && fs.writeFile && match) {
    const base64Payload = match[2];
    const relPath = `textures/${safeName}`;
    try {
      if (fs.mkdir) {
        await fs.mkdir({ path: 'textures', directory: 'DATA', recursive: true }).catch(() => undefined);
      }
      await fs.writeFile({
        path: relPath,
        data: base64Payload,
        directory: 'DATA',
        recursive: true,
      });
      return {
        savedPath: `AppData/${relPath}`,
        target: 'mobile_app_data',
      };
    } catch {
      // Fall through gracefully
    }
  }

  return { savedPath: safeName, target: 'browser' };
}
