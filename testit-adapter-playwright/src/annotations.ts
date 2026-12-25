import type { Label, Link } from "testit-js-commons";
import type { MetadataMessage } from "./labels";

/** Playwright TestAnnotation shape (type + description). */
export type TestAnnotation = { type: string; description: string };

/** Annotation types written at test declaration (available to the reporter without the body). */
export const AnnotationType = {
  externalId: "testit.externalId",
  displayName: "testit.displayName",
  title: "testit.title",
  description: "testit.description",
  namespace: "testit.namespace",
  classname: "testit.classname",
  layer: "testit.layer",
  externalKey: "testit.externalKey",
  workItemId: "testit.workItemId",
  labels: "testit.labels",
  tags: "testit.tags",
  links: "testit.links",
  params: "testit.params",
} as const;

export type DeclaredMetadata = {
  externalId?: string;
  displayName?: string;
  title?: string;
  description?: string;
  namespace?: string;
  classname?: string;
  layer?: string;
  externalKey?: string;
  workItemIds?: string[];
  /** String labels or Label objects; serialized as JSON for the annotation. */
  labels?: Array<string | Label>;
  tags?: string[];
  links?: Link[];
  params?: Record<string, string>;
};

function pushScalar(
  out: TestAnnotation[],
  type: string,
  value: string | undefined,
): void {
  if (value == null) {
    return;
  }
  const description = String(value).trim();
  if (!description) {
    return;
  }
  out.push({ type, description });
}

function pushJson(out: TestAnnotation[], type: string, value: unknown): void {
  if (value == null) {
    return;
  }
  out.push({ type, description: JSON.stringify(value) });
}

/**
 * Build Playwright `annotation` entries for declaration-time TMS metadata.
 * Use with `test(title, { annotation: testit.annotations({...}) }, body)`.
 */
export function annotations(meta: DeclaredMetadata): TestAnnotation[] {
  const out: TestAnnotation[] = [];
  pushScalar(out, AnnotationType.externalId, meta.externalId);
  pushScalar(out, AnnotationType.displayName, meta.displayName);
  pushScalar(out, AnnotationType.title, meta.title);
  pushScalar(out, AnnotationType.description, meta.description);
  pushScalar(out, AnnotationType.namespace, meta.namespace);
  pushScalar(out, AnnotationType.classname, meta.classname);
  pushScalar(out, AnnotationType.layer, meta.layer);
  pushScalar(out, AnnotationType.externalKey, meta.externalKey);

  if (meta.workItemIds?.length) {
    for (const id of meta.workItemIds) {
      pushScalar(out, AnnotationType.workItemId, id);
    }
  }

  if (meta.labels?.length) {
    const labels: Label[] = meta.labels.map((label) =>
      typeof label === "string" ? { name: label } : label,
    );
    pushJson(out, AnnotationType.labels, labels);
  }

  if (meta.tags?.length) {
    pushJson(out, AnnotationType.tags, meta.tags);
  }

  if (meta.links?.length) {
    pushJson(out, AnnotationType.links, meta.links);
  }

  if (meta.params && Object.keys(meta.params).length > 0) {
    pushJson(out, AnnotationType.params, meta.params);
  }

  return out;
}

function parseJson<T>(raw: string): T | undefined {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

/**
 * Parse Playwright test.annotations into MetadataMessage.
 * Unknown / non-testit types are ignored.
 */
export function metadataFromAnnotations(
  anns: readonly { type: string; description?: string }[] | undefined | null,
): MetadataMessage {
  if (!anns?.length) {
    return {};
  }

  const result: MetadataMessage = {};
  const workItemIds: string[] = [];

  for (const ann of anns) {
    if (!ann?.type?.startsWith("testit.")) {
      continue;
    }
    const value = ann.description ?? "";

    switch (ann.type) {
      case AnnotationType.externalId:
        if (value) result.externalId = value;
        break;
      case AnnotationType.displayName:
        if (value) result.displayName = value;
        break;
      case AnnotationType.title:
        if (value) result.title = value;
        break;
      case AnnotationType.description:
        if (value) result.description = value;
        break;
      case AnnotationType.namespace:
        if (value) result.namespace = value;
        break;
      case AnnotationType.classname:
        if (value) result.classname = value;
        break;
      case AnnotationType.layer:
        if (value) result.layer = value;
        break;
      case AnnotationType.externalKey:
        if (value) result.externalKey = value;
        break;
      case AnnotationType.workItemId:
        if (value) workItemIds.push(value);
        break;
      case AnnotationType.labels: {
        const parsed = parseJson<Label[]>(value);
        if (parsed) result.labels = parsed;
        break;
      }
      case AnnotationType.tags: {
        const parsed = parseJson<string[]>(value);
        if (parsed) result.tags = parsed;
        break;
      }
      case AnnotationType.links: {
        const parsed = parseJson<Link[]>(value);
        if (parsed) result.links = parsed;
        break;
      }
      case AnnotationType.params: {
        const parsed = parseJson<Record<string, string>>(value);
        if (parsed) result.params = parsed;
        break;
      }
      default:
        break;
    }
  }

  if (workItemIds.length) {
    result.workItemIds = workItemIds;
  }

  return result;
}
