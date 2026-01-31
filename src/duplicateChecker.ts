import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

export interface ProcessedRecord {
	hash: string;
	email: string;
	subject: string;
	processedAt: string;
}

export class DuplicateChecker {
	private processedRecords: Set<string> = new Set();
	private filePath: string;
	private enabled: boolean;

	constructor(enabled: boolean, filePath: string) {
		this.enabled = enabled;
		this.filePath = path.resolve(process.cwd(), filePath);
	}

	loadProcessedRecords(): void {
		if (!this.enabled) {
			return;
		}

		if (!fs.existsSync(this.filePath)) {
			// ファイルが存在しない場合は空のセットで開始
			return;
		}

		try {
			const content = fs.readFileSync(this.filePath, 'utf-8');
			const lines = content.split('\n').filter(line => line.trim() !== '');
			
			for (const line of lines) {
				try {
					const record: ProcessedRecord = JSON.parse(line);
					this.processedRecords.add(record.hash);
				} catch (e: unknown) {
					// 不正なJSON行はスキップ
					console.warn(`Skipping invalid JSON line in processed records: ${line}`);
				}
			}
		} catch (error) {
			console.warn(`Failed to load processed records: ${error}`);
		}
	}

	isDuplicate(email: string, subject: string, body: string): boolean {
		if (!this.enabled) {
			return false;
		}

		const hash = this.calculateHash(email, subject, body);
		return this.processedRecords.has(hash);
	}

	addProcessed(email: string, subject: string, body: string): void {
		if (!this.enabled) {
			return;
		}

		const hash = this.calculateHash(email, subject, body);
		this.processedRecords.add(hash);

		// ファイルに追記
		const record: ProcessedRecord = {
			hash,
			email,
			subject,
			processedAt: new Date().toISOString()
		};

		const logDir = path.dirname(this.filePath);
		if (!fs.existsSync(logDir)) {
			fs.mkdirSync(logDir, { recursive: true });
		}

		try {
			fs.appendFileSync(this.filePath, JSON.stringify(record) + '\n', 'utf-8');
		} catch (error) {
			console.error(`Failed to save processed record: ${error}`);
		}
	}

	private calculateHash(email: string, subject: string, body: string): string {
		const data = `${email}|${subject}|${body}`;
		return crypto.createHash('sha256').update(data, 'utf-8').digest('hex');
	}

	getProcessedCount(): number {
		return this.processedRecords.size;
	}
}
