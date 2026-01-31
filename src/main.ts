import fs from 'fs';
import path from 'path';
import { ImapClient, ImapConfig } from './imapClient';
import { parseCsv, CsvRecord } from './csvParser';
import { loadTemplate, renderTemplate, TemplateVariables } from './templateEngine';
import { generateMimeMessage } from './mimeGenerator';
import { DuplicateChecker } from './duplicateChecker';

interface Config {
	imap: ImapConfig;
	draftsFolder: string;
	from: {
		name: string;
		email: string;
	};
	subject: string;
	template: string;
	csv: {
		path: string;
		encoding: string;
	};
	duplicateCheck?: {
		enabled: boolean;
		processedFile: string;
	};
	enableHtmlLinks?: boolean;
	verbose?: boolean;
}

function readConfig(): Config {
	const cfgPath = path.resolve(process.cwd(), 'config', 'config.json');
	if (!fs.existsSync(cfgPath)) {
		throw new Error(`config.json not found at ${cfgPath}`);
	}
	return JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
}

function appendLog(message: string): void {
	const logDir = path.resolve(process.cwd(), 'logs');
	if (!fs.existsSync(logDir)) {
		fs.mkdirSync(logDir, { recursive: true });
	}
	const logPath = path.join(logDir, 'task.log');
	const now = new Date().toISOString();
	fs.appendFileSync(logPath, `[${now}] ${message}\n`, { encoding: 'utf8' });
}

function log(message: string, verbose: boolean = false): void {
	if (verbose) {
		console.log(message);
	}
	appendLog(message);
}

(async () => {
	let imapClient: ImapClient | null = null;
	try {
		log('=== Mail Draft Generator: Start ===', true);
		
		// 1. 設定ファイル読込
		const config = readConfig();
		log('Configuration loaded', config.verbose);

		// 2. CSV解析
		log(`Loading CSV: ${config.csv.path}`, config.verbose);
		const records = parseCsv(config.csv.path, config.csv.encoding as BufferEncoding);
		log(`Loaded ${records.length} records from CSV`, true);

		// 3. テンプレート読込
		const templatePath = path.join('templates', config.template);
		log(`Loading template: ${templatePath}`, config.verbose);
		const template = loadTemplate(templatePath);
		log('Template loaded', config.verbose);

		// 4. 処理済みレコード読込（重複チェックが有効な場合）
		const duplicateCheckEnabled = config.duplicateCheck?.enabled !== false;
		const duplicateChecker = new DuplicateChecker(
			duplicateCheckEnabled,
			config.duplicateCheck?.processedFile || 'logs/processed.jsonl'
		);
		
		if (duplicateCheckEnabled) {
			duplicateChecker.loadProcessedRecords();
			log(`Loaded ${duplicateChecker.getProcessedCount()} processed records`, config.verbose);
		}

		// 5. IMAP接続
		log('Connecting to IMAP server...', config.verbose);
		imapClient = new ImapClient(config.imap);
		await imapClient.connect();
		log('IMAP connection established', true);

		// 6. 下書きフォルダ名を取得（append内で開くため、ここでは開かない）
		const draftsFolder = config.draftsFolder || 'Drafts';
		log(`Drafts folder: ${draftsFolder}`, config.verbose);

		// 7. メール生成ループ
		let successCount = 0;
		let skipCount = 0;
		let errorCount = 0;

		for (let i = 0; i < records.length; i++) {
			const record = records[i];
			log(`Processing record ${i + 1}/${records.length}: ${record.Email}`, config.verbose);

			try {
				// 変数置換
				const templateVars: TemplateVariables = {
					Name: record.Name,
					Email: record.Email,
					Company: record.Company
				};

				// テンプレート展開
				const body = renderTemplate(template, templateVars);
				const subject = renderTemplate(config.subject, templateVars);

				// 重複チェック
				if (duplicateCheckEnabled && duplicateChecker.isDuplicate(record.Email, subject, body)) {
					log(`Skipping duplicate: ${record.Email}`, config.verbose);
					skipCount++;
					continue;
				}

				// MIMEメッセージ生成
				const mimeMessage = generateMimeMessage({
					from: config.from,
					to: record.Email,
					subject: subject,
					body: body,
					enableHtmlLinks: config.enableHtmlLinks !== false // デフォルトで有効
				});

				// IMAP APPEND
				const messageBuffer = Buffer.from(mimeMessage, 'utf-8');
				await imapClient.append(draftsFolder, messageBuffer, ['\\Draft']);
				
				log(`Draft created for ${record.Email}`, true);
				successCount++;

				// 処理済みレコードに追加
				if (duplicateCheckEnabled) {
					duplicateChecker.addProcessed(record.Email, subject, body);
				}

			} catch (error) {
				const errorMsg = error instanceof Error ? error.message : String(error);
				log(`Error processing ${record.Email}: ${errorMsg}`, true);
				errorCount++;
			}
		}

		// 8. 後処理
		log(`=== Summary ===`, true);
		log(`Total records: ${records.length}`, true);
		log(`Success: ${successCount}`, true);
		log(`Skipped (duplicate): ${skipCount}`, true);
		log(`Errors: ${errorCount}`, true);
		log('=== Mail Draft Generator: Finished ===', true);

		if (imapClient) {
			imapClient.end();
		}

		// エラーがある場合は非ゼロ終了コード
		if (errorCount > 0) {
			process.exit(1);
		}

	} catch (error) {
		const errorMsg = error instanceof Error ? error.message : String(error);
		log(`Fatal error: ${errorMsg}`, true);
		console.error('Fatal error:', errorMsg);
		
		if (imapClient) {
			imapClient.end();
		}
		
		process.exit(2);
	}
})();
