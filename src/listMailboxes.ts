import path from 'path';
import fs from 'fs';
import { ImapClient, ImapConfig } from './imapClient';
import Imap from 'node-imap';

interface Config {
	imap: ImapConfig;
}

function readConfig(): Config {
	const cfgPath = path.resolve(process.cwd(), 'config', 'config.json');
	if (!fs.existsSync(cfgPath)) {
		throw new Error(`config.json not found at ${cfgPath}`);
	}
	return JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
}

function printBoxes(boxes: any, prefix: string = '', depth: number = 0): void {
	const indent = '  '.repeat(depth);
	for (const name in boxes) {
		const box = boxes[name];
		const fullName = prefix ? `${prefix}/${name}` : name;
		const attrs = box.attribs || [];
		const isDraft = attrs.includes('\\Drafts') || 
		               name.toLowerCase().includes('draft') ||
		               name.toLowerCase().includes('下書き');
		
		const marker = isDraft ? ' [DRAFTS FOLDER]' : '';
		console.log(`${indent}- ${fullName}${marker}`);
		
		if (box.children) {
			printBoxes(box.children, fullName, depth + 1);
		}
	}
}

(async () => {
	let imap: Imap | null = null;
	try {
		console.log('=== IMAP Mailbox List ===\n');
		
		const config = readConfig();
		console.log(`Connecting to ${config.imap.host}...\n`);

		imap = new Imap({
			user: config.imap.user,
			password: config.imap.password,
			host: config.imap.host,
			port: config.imap.port,
			tls: config.imap.secure,
			autotls: 'always',
			tlsOptions: { rejectUnauthorized: false }
		});

		await new Promise<void>((resolve, reject) => {
			imap!.once('ready', () => {
				console.log('Connected successfully.\n');
				console.log('Available mailboxes:\n');
				
				imap!.getBoxes((err: Error | null, boxes: any) => {
					if (err) {
						reject(err);
					} else {
						printBoxes(boxes);
						console.log('\n=== Search for Drafts folders ===');
						console.log('Look for folders marked with [DRAFTS FOLDER] above.');
						console.log('Common draft folder names:');
						console.log('  - Drafts');
						console.log('  - 下書き');
						console.log('  - INBOX.Drafts');
						console.log('  - Draft');
						resolve();
					}
				});
			});

			imap!.once('error', (err: Error) => {
				reject(err);
			});

			imap!.connect();
		});

		if (imap) {
			imap.end();
		}
		
		console.log('\n=== Done ===');
	} catch (error) {
		const errorMsg = error instanceof Error ? error.message : String(error);
		console.error('Error:', errorMsg);
		if (imap) {
			imap.end();
		}
		process.exit(1);
	}
})();
