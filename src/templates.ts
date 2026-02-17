import * as fs from "fs";
import * as path from "path";

export interface SubjectTemplate {
  id: string;
  displayName: string;
  dirName: string;
  scrawlTemplate: string;
  memoTemplate: string;
}

export interface TemplatesMeta {
  subjects: SubjectTemplate[];
}

export function loadTemplates(templateDir: string): SubjectTemplate[] {
  const metaPath = path.join(templateDir, "templates.json");
  if (!fs.existsSync(metaPath)) {
    return [];
  }

  const raw = fs.readFileSync(metaPath, "utf8");
  const json = JSON.parse(raw) as TemplatesMeta;
  return json.subjects || [];
}

export function writeTemplates(
  templateDir: string,
  meta: TemplatesMeta
): void {
  const metaPath = path.join(templateDir, "templates.json");
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), "utf8");
}

export function ensureTemplateDir(templateDir: string): void {
  fs.mkdirSync(templateDir, { recursive: true });
}

export function safeRead(p: string): string {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return "";
  }
}

export function initTemplateDir(templateDir: string): void {
  ensureTemplateDir(templateDir);

  const metaPath = path.join(templateDir, "templates.json");
  if (!fs.existsSync(metaPath)) {
    const meta: TemplatesMeta = {
      subjects: [
        {
          id: "sample",
          displayName: "サンプル教科",
          dirName: "sample",
          scrawlTemplate: "sample/SCRAWL.md",
          memoTemplate: "sample/MEMO.md"
        }
      ]
    };
    writeTemplates(templateDir, meta);

    const sampleDir = path.join(templateDir, "sample");
    fs.mkdirSync(sampleDir, { recursive: true });

    const scrawlSample =
      "# サンプル授業ノート\n\n## 今日のテーマ\n\n- \n\n## 板書\n\n- \n";
    const memoSample = "# サンプル補足メモ\n\n- \n";

    fs.writeFileSync(
      path.join(sampleDir, "SCRAWL.md"),
      scrawlSample,
      "utf8"
    );
    fs.writeFileSync(
      path.join(sampleDir, "MEMO.md"),
      memoSample,
      "utf8"
    );
  }
}
