import * as vscode from "vscode";

export interface ShikiNotesConfig {
  workDir: string;
  templateDir: string;
  localLlmEndpoint: string;
  timezone: string;
  lectureDirFormat: string;
  subdirImg: string;
  subdirAssets: string;
  fileScrawl: string;
  fileMemo: string;
  fileOutput: string;
}

export function getConfig(): ShikiNotesConfig {
  const cfg = vscode.workspace.getConfiguration("shiki-notes");

  const workDir = cfg.get<string>("workDir") || "";
  const templateDir = cfg.get<string>("templateDir") || "";
  const localLlmEndpoint = cfg.get<string>("localLlmEndpoint") || "";
  const timezone = cfg.get<string>("timezone") || "Asia/Tokyo";
  const lectureDirFormat =
    cfg.get<string>("lectureDirFormat") || "yyyy-MM-dd_HH-mm";
  const subdirImg = cfg.get<string>("subdir.img") || "img";
  const subdirAssets = cfg.get<string>("subdir.assets") || "assets";
  const fileScrawl = cfg.get<string>("file.scrawl") || "SCRAWL.md";
  const fileMemo = cfg.get<string>("file.memo") || "MEMO.md";
  const fileOutput = cfg.get<string>("file.output") || "OUTPUT.md";

  return {
    workDir,
    templateDir,
    localLlmEndpoint,
    timezone,
    lectureDirFormat,
    subdirImg,
    subdirAssets,
    fileScrawl,
    fileMemo,
    fileOutput
  };
}
