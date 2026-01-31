import Imap from 'node-imap';

export interface ImapConfig {
	host: string;
	port: number;
	secure: boolean;
	user: string;
	password: string;
}

export class ImapClient {
	private imap: Imap;
	private connected: boolean = false;

	constructor(config: ImapConfig) {
		this.imap = new Imap({
			user: config.user,
			password: config.password,
			host: config.host,
			port: config.port,
			tls: config.secure,
			autotls: 'always',
			tlsOptions: { rejectUnauthorized: false }
		});
	}

	async connect(): Promise<void> {
		return new Promise((resolve, reject) => {
			this.imap.once('ready', () => {
				this.connected = true;
				resolve();
			});
			this.imap.once('error', (err: Error) => {
				reject(err);
			});
			this.imap.connect();
		});
	}

	async openBox(boxName: string, readOnly: boolean = false): Promise<any> {
		return new Promise((resolve, reject) => {
			this.imap.openBox(boxName, readOnly, (err: Error | null, box: any) => {
				if (err) reject(err);
				else resolve(box);
			});
		});
	}

	async append(boxName: string, message: Buffer, flags: string[] = ['\\Draft']): Promise<void> {
		return new Promise((resolve, reject) => {
			// Outlook互換性のため、フォルダを開いてからAPPEND
			this.imap.openBox(boxName, false, (err: Error | null) => {
				if (err) {
					reject(err);
					return;
				}
				
				// APPEND実行（Outlook互換性のため、\Seenフラグは含めない）
				this.imap.append(message, { mailbox: boxName, flags }, (err: Error | null) => {
					if (err) {
						reject(err);
					} else {
						resolve();
					}
				});
			});
		});
	}

	end(): void {
		if (this.connected) {
			this.imap.end();
			this.connected = false;
		}
	}

	isConnected(): boolean {
		return this.connected;
	}
}
