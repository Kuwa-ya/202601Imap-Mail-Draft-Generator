import { TemplateVariables, convertTextToHtml } from './templateEngine';

export interface MimeMessageOptions {
	from: {
		name: string;
		email: string;
	};
	to: string;
	subject: string;
	body: string;
	enableHtmlLinks?: boolean;
}

export function generateMimeMessage(options: MimeMessageOptions): string {
	const { from, to, subject, body, enableHtmlLinks = true } = options;

	// HTMLリンク機能が有効な場合、multipart/alternative形式で生成
	if (enableHtmlLinks) {
		return generateMultipartMessage(from, to, subject, body);
	} else {
		return generatePlainTextMessage(from, to, subject, body);
	}
}

function generateMultipartMessage(
	from: { name: string; email: string },
	to: string,
	subject: string,
	body: string
): string {
	const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;
	const htmlBody = convertTextToHtml(body);
	const messageId = generateMessageId(from.email);

	// MIMEヘッダーを生成
	const headers: string[] = [];
	headers.push(`Message-ID: ${messageId}`);
	headers.push(`From: ${formatAddress(from.name, from.email)}`);
	headers.push(`To: ${to}`);
	headers.push(`Subject: ${encodeMimeHeader(subject)}`);
	headers.push(`Date: ${formatDate(new Date())}`);
	headers.push(`MIME-Version: 1.0`);
	headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
	headers.push(`X-Mailer: IMAP-Mail-Draft-Generator`);
	// Outlook互換性のため、下書きフラグを示すヘッダーを追加
	headers.push(`X-Draft-Info: 1`);

	// メッセージ本文（multipart/alternative）
	const parts: string[] = [];
	
	// プレーンテキスト部分
	parts.push(`--${boundary}`);
	parts.push(`Content-Type: text/plain; charset=UTF-8`);
	parts.push(`Content-Transfer-Encoding: 8bit`);
	parts.push(``);
	parts.push(body);
	
	// HTML部分
	parts.push(`--${boundary}`);
	parts.push(`Content-Type: text/html; charset=UTF-8`);
	parts.push(`Content-Transfer-Encoding: 8bit`);
	parts.push(``);
	parts.push(`<html><body>${htmlBody}</body></html>`);
	
	parts.push(`--${boundary}--`);

	const message = headers.join('\r\n') + '\r\n\r\n' + parts.join('\r\n');

	return message;
}

function generatePlainTextMessage(
	from: { name: string; email: string },
	to: string,
	subject: string,
	body: string
): string {
	const messageId = generateMessageId(from.email);
	
	// MIMEヘッダーを生成
	const headers: string[] = [];
	headers.push(`Message-ID: ${messageId}`);
	headers.push(`From: ${formatAddress(from.name, from.email)}`);
	headers.push(`To: ${to}`);
	headers.push(`Subject: ${encodeMimeHeader(subject)}`);
	headers.push(`Date: ${formatDate(new Date())}`);
	headers.push(`MIME-Version: 1.0`);
	headers.push(`Content-Type: text/plain; charset=UTF-8`);
	headers.push(`Content-Transfer-Encoding: 8bit`);
	headers.push(`X-Mailer: IMAP-Mail-Draft-Generator`);
	// Outlook互換性のため、下書きフラグを示すヘッダーを追加
	headers.push(`X-Draft-Info: 1`);

	// メッセージ本文
	const message = headers.join('\r\n') + '\r\n\r\n' + body;

	return message;
}

function formatAddress(name: string, email: string): string {
	if (name) {
		return `"${encodeMimeHeader(name)}" <${email}>`;
	}
	return email;
}

function encodeMimeHeader(text: string): string {
	// ASCII文字のみの場合はそのまま返す
	if (!/[\x80-\xFF]/.test(text)) {
		return text;
	}

	// MIMEエンコード: =?UTF-8?B?<base64>?=
	// 長いテキストは複数のエンコードされた部分に分割（RFC 2047準拠）
	const maxLength = 75; // MIMEエンコードされた行の最大長
	const encoded = Buffer.from(text, 'utf-8').toString('base64');
	
	// 長すぎる場合は分割
	if (encoded.length <= maxLength - 12) { // 12 = "=?UTF-8?B??=" の長さ
		return `=?UTF-8?B?${encoded}?=`;
	}

	// 複数部分に分割
	const parts: string[] = [];
	for (let i = 0; i < encoded.length; i += maxLength - 12) {
		const chunk = encoded.substring(i, i + maxLength - 12);
		parts.push(`=?UTF-8?B?${chunk}?=`);
	}
	return parts.join(' ');
}

function formatDate(date: Date): string {
	const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
	
	const day = days[date.getUTCDay()];
	const month = months[date.getUTCMonth()];
	const dayNum = date.getUTCDate();
	const year = date.getUTCFullYear();
	const hours = String(date.getUTCHours()).padStart(2, '0');
	const minutes = String(date.getUTCMinutes()).padStart(2, '0');
	const seconds = String(date.getUTCSeconds()).padStart(2, '0');
	
	const offset = -date.getTimezoneOffset();
	const offsetHours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
	const offsetMinutes = String(Math.abs(offset) % 60).padStart(2, '0');
	const offsetSign = offset >= 0 ? '+' : '-';
	
	return `${day}, ${dayNum} ${month} ${year} ${hours}:${minutes}:${seconds} ${offsetSign}${offsetHours}${offsetMinutes}`;
}

function generateMessageId(fromEmail: string): string {
	const domain = fromEmail.split('@')[1] || 'localhost';
	const timestamp = Date.now();
	const random = Math.random().toString(36).substring(2, 15);
	return `<${timestamp}.${random}@${domain}>`;
}
