/**
 * Storage Adapter Layer - Local File Store for Offline Mode (PRD §4.1, §4.2)
 * Persists files to browser's IndexedDB or base64 in localStorage for small files
 */

import type { StorageAdapter } from './datastore';

const LS_FILES_PREFIX = 'talentledger.files.';
const LS_FILES_INDEX_KEY = 'talentledger.files.index';

interface FileInfo {
  fileId: string;
  fileName: string;
  mimeType: string;
  size: number;
  folderId: string;
  createdAt: number;
}

export class LocalFileStore implements StorageAdapter {
  private fileIndex: Map<string, FileInfo> = new Map();

  async ensureFolder(path: string): Promise<string> {
    // In local mode, folders are virtual - just return the path as folderId
    const folderId = `folder_${path.replace(/[^a-zA-Z0-9]/g, '_')}`;
    
    // Load index and register folder
    this.loadIndex();
    
    // For simplicity in local mode, we treat paths as folder IDs
    return folderId;
  }

  async saveFile(
    folderId: string, 
    fileName: string, 
    content: Blob | ArrayBuffer, 
    mimeType?: string
  ): Promise<{ fileId: string; url: string }> {
    this.loadIndex();
    
    const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Convert content to base64 for localStorage storage
    let base64Content: string;
    let actualMimeType: string;
    let size: number;
    
    if (content instanceof Blob) {
      base64Content = await this.blobToBase64(content);
      actualMimeType = content.type || mimeType || 'application/octet-stream';
      size = content.size;
    } else {
      base64Content = this.arrayBufferToBase64(content);
      actualMimeType = mimeType || 'application/octet-stream';
      size = content.byteLength;
    }
    
    // Store file content
    const storageKey = LS_FILES_PREFIX + fileId;
    localStorage.setItem(storageKey, base64Content);
    
    // Update index
    const fileInfo: FileInfo = {
      fileId,
      fileName,
      mimeType: actualMimeType,
      size,
      folderId,
      createdAt: Date.now(),
    };
    
    this.fileIndex.set(fileId, fileInfo);
    this.persistIndex();
    
    // Create object URL for immediate access
    const blob = this.base64ToBlob(base64Content, actualMimeType);
    const url = URL.createObjectURL(blob);
    
    return { fileId, url };
  }

  async getFile(fileId: string): Promise<ArrayBuffer> {
    const storageKey = LS_FILES_PREFIX + fileId;
    const base64Content = localStorage.getItem(storageKey);
    
    if (!base64Content) {
      throw new Error(`File not found: ${fileId}`);
    }
    
    return this.base64ToArrayBuffer(base64Content);
  }

  async deleteFile(fileId: string): Promise<void> {
    const storageKey = LS_FILES_PREFIX + fileId;
    localStorage.removeItem(storageKey);
    
    this.loadIndex();
    this.fileIndex.delete(fileId);
    this.persistIndex();
  }

  private async blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private base64ToBlob(base64: string, mimeType: string): Blob {
    const byteString = atob(base64.split(',')[1] || base64);
    const ab = new ArrayBuffer(byteString.length);
    const ia = new Uint8Array(ab);
    for (let i = 0; i < byteString.length; i++) {
      ia[i] = byteString.charCodeAt(i);
    }
    return new Blob([ab], { type: mimeType });
  }

  private loadIndex(): void {
    try {
      const raw = localStorage.getItem(LS_FILES_INDEX_KEY);
      if (raw) {
        const files: FileInfo[] = JSON.parse(raw);
        this.fileIndex = new Map(files.map(f => [f.fileId, f]));
      }
    } catch {
      this.fileIndex = new Map();
    }
  }

  private persistIndex(): void {
    try {
      const files = Array.from(this.fileIndex.values());
      localStorage.setItem(LS_FILES_INDEX_KEY, JSON.stringify(files));
    } catch (e) {
      console.error('Failed to persist file index:', e);
    }
  }

  /**
   * Get total storage usage in bytes
   */
  getTotalUsage(): number {
    this.loadIndex();
    let total = 0;
    for (const file of this.fileIndex.values()) {
      total += file.size;
    }
    return total;
  }

  /**
   * List all files in a folder
   */
  async listFiles(folderId: string): Promise<FileInfo[]> {
    this.loadIndex();
    return Array.from(this.fileIndex.values()).filter(f => f.folderId === folderId);
  }
}
