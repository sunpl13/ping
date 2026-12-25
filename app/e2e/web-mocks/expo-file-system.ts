// E2E 웹 빌드 전용 expo-file-system 가짜. 사진 파일을 메모리에만 둔다.
const files = new Map<string, string>();
const dirs = new Set<string>();

const join = (...parts: (string | { uri: string })[]) =>
  parts.map((p) => (typeof p === 'string' ? p : p.uri).replace(/\/$/, '')).join('/');

export const Paths = { document: { uri: 'file:///e2e/document' }, cache: { uri: 'file:///e2e/cache' } };

export class Directory {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = join(...parts);
  }
  get exists() {
    return dirs.has(this.uri);
  }
  create() {
    dirs.add(this.uri);
  }
  delete() {
    dirs.delete(this.uri);
    for (const k of [...files.keys()]) if (k.startsWith(this.uri)) files.delete(k);
  }
}

export class File {
  uri: string;
  constructor(...parts: (string | { uri: string })[]) {
    this.uri = parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : join(...parts);
  }
  get exists() {
    return files.has(this.uri);
  }
  copy(dest: File) {
    // 화면에 그릴 수 있게 복사본 주소로 원본(data URI)을 그대로 쓴다
    dest.uri = this.uri;
    files.set(dest.uri, this.uri);
  }
  writeSync(text: string, opts?: { append?: boolean }) {
    files.set(this.uri, (opts?.append ? (files.get(this.uri) ?? '') : '') + text);
  }
  textSync() {
    return files.get(this.uri) ?? '';
  }
  delete() {
    files.delete(this.uri);
  }
}
