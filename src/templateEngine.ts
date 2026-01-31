import fs from 'fs';
import path from 'path';

export interface TemplateVariables {
	Name: string;
	Email: string;
	Company?: string;
}

export function loadTemplate(templatePath: string): string {
	const fullPath = path.resolve(process.cwd(), templatePath);
	if (!fs.existsSync(fullPath)) {
		throw new Error(`Template file not found: ${fullPath}`);
	}
	return fs.readFileSync(fullPath, 'utf8');
}

export function renderTemplate(template: string, variables: TemplateVariables): string {
	let result = template;

	// 条件分岐処理: {{#if 変数名}}...{{/if}}
	result = processConditionalBlocks(result, variables);

	// 変数置換: {{変数名}}
	result = replaceVariables(result, variables);

	return result;
}

/**
 * テキスト内のURLをHTMLリンクに変換
 */
export function convertUrlsToHtmlLinks(text: string): string {
	// まず、メールアドレスを一時的に保護（リンク化しないようにする）
	const emailPlaceholders: string[] = [];
	const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
	
	let processedText = text.replace(emailPattern, (email) => {
		const placeholder = `__EMAIL_${emailPlaceholders.length}__`;
		emailPlaceholders.push(email);
		return placeholder;
	});
	
	// URLパターン:
	// 1. http://, https://で始まる完全なURL
	// 2. サブドメイン.ドメイン名.TLD の形式（例: www.example.com, blog.example.com, api.example.org）
	const urlPattern = /(https?:\/\/[^\s<>"{}|\\^`\[\]]+|[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:\/[^\s<>"{}|\\^`\[\]]*)?)/gi;
	
	processedText = processedText.replace(urlPattern, (url) => {
		// 既にhttp://またはhttps://で始まっている場合はそのまま
		if (/^https?:\/\//i.test(url)) {
			const escapedUrl = escapeHtml(url);
			return `<a href="${escapedUrl}">${escapedUrl}</a>`;
		}
		
		// サブドメイン形式（例: www.example.com, blog.example.com）の場合はhttps://を追加
		if (/^[a-zA-Z0-9]/.test(url)) {
			const fullUrl = `https://${url}`;
			const escapedUrl = escapeHtml(url);
			const escapedFullUrl = escapeHtml(fullUrl);
			return `<a href="${escapedFullUrl}">${escapedUrl}</a>`;
		}
		
		// その他の場合はそのまま返す（リンク化しない）
		return url;
	});
	
	// メールアドレスを復元
	emailPlaceholders.forEach((email, index) => {
		processedText = processedText.replace(`__EMAIL_${index}__`, email);
	});
	
	return processedText;
}

/**
 * テキストをHTML形式に変換（改行を<br>に変換、URLをリンク化）
 */
export function convertTextToHtml(text: string): string {
	// まず改行を<br>に変換
	let html = text.replace(/\r\n/g, '<br>').replace(/\n/g, '<br>').replace(/\r/g, '<br>');
	
	// URLをリンクに変換
	html = convertUrlsToHtmlLinks(html);
	
	// HTMLエスケープ（リンクタグと<br>タグを除く）
	html = escapeHtmlExceptTags(html);
	
	return html;
}

/**
 * HTMLエスケープ（リンクタグと<br>タグを除く）
 */
function escapeHtmlExceptTags(text: string): string {
	// リンクタグと<br>タグを一時的に置換
	const tagPlaceholders: string[] = [];
	const tagPattern = /(<a\s+href="[^"]+"[^>]*>[^<]+<\/a>|<br\s*\/?>)/gi;
	
	let html = text.replace(tagPattern, (match) => {
		const placeholder = `__TAG_${tagPlaceholders.length}__`;
		tagPlaceholders.push(match);
		return placeholder;
	});
	
	// 残りのテキストをHTMLエスケープ
	html = escapeHtml(html);
	
	// タグを復元
	tagPlaceholders.forEach((tag, index) => {
		html = html.replace(`__TAG_${index}__`, tag);
	});
	
	return html;
}

/**
 * HTMLエスケープ
 */
function escapeHtml(text: string): string {
	return text
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

function processConditionalBlocks(template: string, variables: TemplateVariables): string {
	const ifPattern = /\{\{#if\s+(\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g;
	
	return template.replace(ifPattern, (match, varName, content) => {
		const value = getVariableValue(variables, varName);
		// 変数が存在し、空でない場合のみ表示
		if (value && value.trim() !== '') {
			return content;
		}
		return '';
	});
}

function replaceVariables(template: string, variables: TemplateVariables): string {
	const varPattern = /\{\{(\w+)\}\}/g;
	
	return template.replace(varPattern, (match, varName) => {
		const value = getVariableValue(variables, varName);
		return value || '';
	});
}

function getVariableValue(variables: TemplateVariables, varName: string): string {
	switch (varName) {
		case 'Name':
			return variables.Name || '';
		case 'Email':
			return variables.Email || '';
		case 'Company':
			return variables.Company || '';
		default:
			return '';
	}
}
