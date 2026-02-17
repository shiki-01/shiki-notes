import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import * as http from "http";
import * as https from "https";
import { getConfig, ShikiNotesConfig } from "./config";
import {
	loadTemplates,
	writeTemplates,
	initTemplateDir,
	safeRead,
	TemplatesMeta
} from "./templates";
import { formatLectureDirName } from "./time";

export function activate(context: vscode.ExtensionContext) {
	const setupOnboardingCmd = vscode.commands.registerCommand(
		"shiki-notes.setupOnboarding",
		async () => {
			const cfgRaw = vscode.workspace.getConfiguration("shiki-notes");
			const workspaceFolders = vscode.workspace.workspaceFolders;
			const defaultWorkDir =
				cfgRaw.get<string>("workDir") ||
				(workspaceFolders && workspaceFolders.length > 0
					? workspaceFolders[0].uri.fsPath
					: "");

			const workDirInput = await vscode.window.showInputBox({
				prompt:
					"作業ディレクトリを絶対パスで入力してください（空なら現在の workspace）",
				value: defaultWorkDir
			});
			const workDir =
				workDirInput && workDirInput.trim().length > 0
					? workDirInput.trim()
					: defaultWorkDir;

			const templateDirInput = await vscode.window.showInputBox({
				prompt:
					"テンプレートディレクトリを絶対パスで入力してください（空なら <workDir>/.shiki-templates）",
				value: cfgRaw.get<string>("templateDir") || ""
			});

			const templateDir =
				templateDirInput && templateDirInput.trim().length > 0
					? templateDirInput.trim()
					: workDir
						? path.join(workDir, ".shiki-templates")
						: "";

			const llmInput = await vscode.window.showInputBox({
				prompt:
					"ローカル LLM のエンドポイントを入力してください（空でも可）",
				value: cfgRaw.get<string>("localLlmEndpoint") || ""
			});

			const tzInput = await vscode.window.showInputBox({
				prompt: "タイムゾーンを入力してください（例: Asia/Tokyo）",
				value: cfgRaw.get<string>("timezone") || "Asia/Tokyo"
			});

			const timezone =
				tzInput && tzInput.trim().length > 0 ? tzInput.trim() : "Asia/Tokyo";

			await cfgRaw.update(
				"workDir",
				workDir,
				vscode.ConfigurationTarget.Global
			);
			await cfgRaw.update(
				"templateDir",
				templateDir,
				vscode.ConfigurationTarget.Global
			);
			await cfgRaw.update(
				"localLlmEndpoint",
				llmInput || "",
				vscode.ConfigurationTarget.Global
			);
			await cfgRaw.update(
				"timezone",
				timezone,
				vscode.ConfigurationTarget.Global
			);

			if (templateDir) {
				initTemplateDir(templateDir);
			}

			vscode.window.showInformationMessage(
				"Shiki Notes の設定とテンプレートを初期化しました。"
			);
		}
	);

	const addSubjectTemplateCmd = vscode.commands.registerCommand(
		"shiki-notes.addSubjectTemplate",
		async () => {
			const cfg = getConfig();
			const workspaceFolders = vscode.workspace.workspaceFolders;
			const baseDir =
				cfg.workDir ||
				(workspaceFolders && workspaceFolders.length > 0
					? workspaceFolders[0].uri.fsPath
					: "");
			if (!baseDir) {
				vscode.window.showErrorMessage(
					"Workspace か shiki-notes.workDir を設定してください。"
				);
				return;
			}

			const templateDir =
				cfg.templateDir || path.join(baseDir, ".shiki-templates");
			initTemplateDir(templateDir);

			const id = await vscode.window.showInputBox({
				prompt: "教科 ID（英数字）を入力してください",
				validateInput: (v) =>
					!v || v.trim().length === 0 ? "必須です" : undefined
			});
			if (!id) {
				return;
			}

			const displayName = await vscode.window.showInputBox({
				prompt: "教科の表示名を入力してください",
				value: id
			});
			if (!displayName) {
				return;
			}

			const dirNameInput = await vscode.window.showInputBox({
				prompt: "ディレクトリ名（空なら ID と同じ）",
				value: id
			});
			const dirName =
				dirNameInput && dirNameInput.trim().length > 0
					? dirNameInput.trim()
					: id;

			const metaPath = path.join(templateDir, "templates.json");
			let meta: TemplatesMeta = { subjects: [] };
			if (fs.existsSync(metaPath)) {
				meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
				meta.subjects = meta.subjects || [];
			}

			meta.subjects.push({
				id,
				displayName,
				dirName,
				scrawlTemplate: `${dirName}/SCRAWL.md`,
				memoTemplate: `${dirName}/MEMO.md`
			});

			writeTemplates(templateDir, meta);

			const subjectDir = path.join(templateDir, dirName);
			fs.mkdirSync(subjectDir, { recursive: true });

			const scrawlPath = path.join(subjectDir, "SCRAWL.md");
			const memoPath = path.join(subjectDir, "MEMO.md");

			const scrawlContent = `# ${displayName} - 授業ノートテンプレ\n\n## 今日のテーマ\n\n- \n\n## 板書\n\n- \n`;
			const memoContent = `# ${displayName} - 補足メモテンプレ\n\n- \n`;

			fs.writeFileSync(scrawlPath, scrawlContent, "utf8");
			fs.writeFileSync(memoPath, memoContent, "utf8");

			vscode.window.showInformationMessage(
				`教科テンプレートを追加しました: ${displayName}`
			);
		}
	);

	const createLectureFolderCmd = vscode.commands.registerCommand(
		"shiki-notes.createLectureFolder",
		async () => {
			const cfg = getConfig();
			const workspaceFolders = vscode.workspace.workspaceFolders;
			if (!workspaceFolders && !cfg.workDir) {
				vscode.window.showErrorMessage(
					"Workspace か shiki-notes.workDir を設定してください。"
				);
				return;
			}

			const baseDir =
				cfg.workDir || workspaceFolders![0].uri.fsPath;
			const templateDir =
				cfg.templateDir || path.join(baseDir, ".shiki-templates");

			const subjects = loadTemplates(templateDir);
			if (subjects.length === 0) {
				vscode.window.showErrorMessage(
					"テンプレートが見つかりません。Shiki Notes: Setup / Initialize を実行してください。"
				);
				return;
			}

			const picked = await vscode.window.showQuickPick(
				subjects.map((s) => ({
					label: s.displayName,
					description: s.id
				})),
				{ placeHolder: "教科を選択してください" }
			);
			if (!picked) {
				return;
			}

			const subject = subjects.find((s) => s.id === picked.description);
			if (!subject) {
				return;
			}

			const stamp = formatLectureDirName(
				cfg.lectureDirFormat,
				cfg.timezone
			);

			const subjectRoot = subject.dirName
				? path.join(baseDir, subject.dirName)
				: baseDir;

			const lectureDir = path.join(subjectRoot, stamp);
			fs.mkdirSync(lectureDir, { recursive: true });

			const imgDir = path.join(lectureDir, cfg.subdirImg);
			const assetsDir = path.join(lectureDir, cfg.subdirAssets);
			fs.mkdirSync(imgDir, { recursive: true });
			fs.mkdirSync(assetsDir, { recursive: true });

			fs.writeFileSync(path.join(imgDir, ".gitkeep"), "");
			fs.writeFileSync(path.join(assetsDir, ".gitkeep"), "");

			const scrawlTemplatePath = path.join(
				templateDir,
				subject.scrawlTemplate
			);
			const memoTemplatePath = path.join(
				templateDir,
				subject.memoTemplate
			);

			const scrawlFile = path.join(lectureDir, cfg.fileScrawl);
			const memoFile = path.join(lectureDir, cfg.fileMemo);

			fs.writeFileSync(scrawlFile, safeRead(scrawlTemplatePath));
			fs.writeFileSync(memoFile, safeRead(memoTemplatePath));

			vscode.window.showInformationMessage(
				`講義フォルダを作成しました: ${lectureDir}`
			);

			const scrawlUri = vscode.Uri.file(scrawlFile);
			vscode.window.showTextDocument(scrawlUri);
		}
	);

	const generateOutputCmd = vscode.commands.registerCommand(
		"shiki-notes.generateOutput",
		async () => {
			const cfg = getConfig();

			let targetFolder = "";
			const editor = vscode.window.activeTextEditor;
			if (editor) {
				const currentFile = editor.document.uri.fsPath;
				const currentDir = path.dirname(currentFile);
				const fileName = path.basename(currentFile);
				if (fileName === cfg.fileScrawl) {
					targetFolder = currentDir;
				}
			}

			if (!targetFolder) {
				const workspaceFolders = vscode.workspace.workspaceFolders;
				const baseDir =
					cfg.workDir ||
					(workspaceFolders && workspaceFolders.length > 0
						? workspaceFolders[0].uri.fsPath
						: "");

				const input = await vscode.window.showInputBox({
					prompt:
						"OUTPUT を生成する授業ディレクトリの絶対パスを入力してください（空なら作業ディレクトリ）",
					value: baseDir
				});

				targetFolder =
					input && input.trim().length > 0 ? input.trim() : baseDir;
			}

			if (!targetFolder) {
				vscode.window.showErrorMessage(
					"対象フォルダを特定できませんでした。"
				);
				return;
			}

			const scrawlPath = path.join(targetFolder, cfg.fileScrawl);
			if (!fs.existsSync(scrawlPath)) {
				vscode.window.showWarningMessage(
					`${cfg.fileScrawl} が見つかりません。このフォルダは Shiki Notes の授業ディレクトリではない可能性があるため、処理をスキップします。`
				);
				return;
			}

			const memoPath = path.join(targetFolder, cfg.fileMemo);
			const scrawl = safeRead(scrawlPath);
			const memo = safeRead(memoPath);

			const assetsDir = path.join(targetFolder, cfg.subdirAssets);
			let assetLinks = "";
			if (fs.existsSync(assetsDir)) {
				const files = fs.readdirSync(assetsDir);
				assetLinks = files
					.filter((f) => f !== ".gitkeep")
					.map((f) => `- [${f}](${cfg.subdirAssets}/${f})`)
					.join("\n");
			}

			let summary = "";
			if (cfg.localLlmEndpoint) {
				const prompt = [
					"以下は授業中の走り書き(SCRAWL)とメモ(MEMO)です。",
					"テスト対策用の分かりやすいまとめを、Markdown で出力してください。",
					"",
					`# ${cfg.fileScrawl}`,
					scrawl,
					"",
					`# ${cfg.fileMemo}`,
					memo
				].join("\n");

				try {
					summary = await callLocalLlm(cfg.localLlmEndpoint, prompt);
				} catch (e) {
					vscode.window.showWarningMessage(
						"ローカルLLMへの接続に失敗したため、テンプレベースで OUTPUT を生成します。"
					);
				}
			}

			const output = summary
				? summary
				: [
					"# 授業まとめ",
					"",
					"## 今日の内容",
					"",
					scrawl,
					"",
					"## 補足メモ",
					"",
					memo,
					"",
					"## 資料リンク",
					"",
					assetLinks
				].join("\n");

			const outPath = path.join(targetFolder, cfg.fileOutput);
			fs.writeFileSync(outPath, output);
			vscode.window.showInformationMessage(
				`${cfg.fileOutput} を生成しました。`
			);

			const outUri = vscode.Uri.file(outPath);
			vscode.window.showTextDocument(outUri);
		}
	);


	context.subscriptions.push(
		setupOnboardingCmd,
		addSubjectTemplateCmd,
		createLectureFolderCmd,
		generateOutputCmd
	);
}

export function deactivate() { }

async function callLocalLlm(
	endpoint: string,
	prompt: string
): Promise<string> {
	return new Promise((resolve, reject) => {
		const url = new URL(endpoint);
		const client = url.protocol === "https:" ? https : http;

		const body = JSON.stringify({
			prompt,
			max_tokens: 2048
			// 使うエンジンに合わせて調整
		});

		const req = client.request(
			{
				hostname: url.hostname,
				port: url.port,
				path: url.pathname + url.search,
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					"Content-Length": Buffer.byteLength(body)
				}
			},
			(res) => {
				let data = "";
				res.on("data", (chunk) => (data += chunk));
				res.on("end", () => {
					try {
						const json = JSON.parse(data);
						const text =
							json.text ||
							json.choices?.[0]?.text ||
							json.choices?.[0]?.message?.content ||
							"";
						resolve(text);
					} catch {
						resolve("");
					}
				});
			}
		);

		req.on("error", reject);
		req.write(body);
		req.end();
	});
}
