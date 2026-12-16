import path from "path";
import { Utils } from "testit-js-commons";

export function resolveNamespace(file?: string, cwd: string = process.cwd()): string | undefined {
  if (!file) {
    return undefined;
  }
  const rel = path.isAbsolute(file) ? path.relative(cwd, file) : file;
  return Utils.getDir(rel);
}

export function resolveClassName(file?: string): string | undefined {
  return file ? Utils.getFileName(file) : undefined;
}
