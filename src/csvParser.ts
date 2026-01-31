import fs from 'fs';
import path from 'path';

export interface CsvRecord {
	Email: string;
	Name: string;
	Company?: string;
}

export function parseCsv(filePath: string, encoding: BufferEncoding = 'utf8'): CsvRecord[] {
	const fullPath = path.resolve(process.cwd(), filePath);
	if (!fs.existsSync(fullPath)) {
		throw new Error(`CSV file not found: ${fullPath}`);
	}

	const content = fs.readFileSync(fullPath, encoding);
	const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');
	
	if (lines.length === 0) {
		throw new Error('CSV file is empty');
	}

	// ヘッダー行を解析
	const headers = lines[0].split(',').map(h => h.trim());
	const emailIndex = headers.indexOf('Email');
	const nameIndex = headers.indexOf('Name');
	const companyIndex = headers.indexOf('Company');

	if (emailIndex === -1 || nameIndex === -1) {
		throw new Error('CSV must contain Email and Name columns');
	}

	const records: CsvRecord[] = [];

	// データ行を解析
	for (let i = 1; i < lines.length; i++) {
		const line = lines[i];
		const values = parseCsvLine(line);
		
		if (values.length <= Math.max(emailIndex, nameIndex)) {
			console.warn(`Skipping line ${i + 1}: insufficient columns`);
			continue;
		}

		const email = values[emailIndex]?.trim();
		const name = values[nameIndex]?.trim();

		if (!email || !name) {
			console.warn(`Skipping line ${i + 1}: Email or Name is empty`);
			continue;
		}

		const record: CsvRecord = {
			Email: email,
			Name: name
		};

		if (companyIndex !== -1 && values[companyIndex]) {
			record.Company = values[companyIndex].trim();
		}

		records.push(record);
	}

	return records;
}

function parseCsvLine(line: string): string[] {
	const values: string[] = [];
	let current = '';
	let inQuotes = false;

	for (let i = 0; i < line.length; i++) {
		const char = line[i];
		
		if (char === '"') {
			if (inQuotes && line[i + 1] === '"') {
				// エスケープされた引用符
				current += '"';
				i++;
			} else {
				// 引用符の開始/終了
				inQuotes = !inQuotes;
			}
		} else if (char === ',' && !inQuotes) {
			values.push(current);
			current = '';
		} else {
			current += char;
		}
	}
	
	values.push(current);
	return values;
}
