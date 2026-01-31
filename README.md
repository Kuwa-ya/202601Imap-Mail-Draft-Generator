# IMAPメール下書き自動生成CLIツール

## 概要

CSVで管理された宛先情報を元に、Node.jsを用いてIMAP経由でメール下書きを自動生成するCLIツールです。  
Outlook / Webメール上で確認・送信可能な状態の下書きを作成します。  
※本システムは送信は行わず、下書き生成までを責務とします。

---

## 主な特徴

- IMAP (node-imap) を利用し、主要メールサービスに対応
- CSV形式の宛先情報から一括で下書き生成
- テンプレート機能（{{変数名}}形式、条件分岐対応）
- 重複防止機能（同じメールの重複生成を防止）
- ローカルPCのみで完結、クラウド不要
- Windowsタスクスケジューラ等で定期実行可能
- ログ出力（テキスト形式）

---

## ディレクトリ構成

```
root/
├─ src/                # 本体ソース
├─ config/             # 設定ファイル（サンプルのみgit管理）
├─ templates/          # メールテンプレート
├─ data/               # CSVデータ（サンプルのみgit管理）
├─ logs/               # ログ出力（.gitignore推奨）
├─ scripts/            # 補助スクリプト
├─ dist/               # ビルド成果物（.gitignore推奨）
├─ package.json
├─ tsconfig.json
├─ README.md
└─ node_imap_draft_spec.md
```

---

## セットアップ

1. 依存パッケージのインストール

	 ```powershell
	 npm install
	 ```

2. 設定ファイルの作成

	 - `config/config.json` … IMAP接続情報、送信者情報など
	 - `data/recipients.csv` … 宛先情報（Email, Name, Company）

	 サンプル（git管理用）を`config/config.sample.json`, `data/recipients.sample.csv`として同梱しています。  
	 本番用は`config.json`, `recipients.csv`にリネームし、**パスワード等は必ず書き換えてください**。

3. テンプレートの準備

	 - `templates/default.txt` … メール本文テンプレート（サンプルを同梱）

---

## 使い方

### ビルド＆実行

```powershell
npm run build
npm run start
```

またはTypeScriptのまま実行:
```powershell
npm run dev
```

### ドラフトフォルダの確認

IMAPサーバー上のメールボックス一覧を表示し、ドラフトフォルダを確認できます:

```powershell
npm run list-mailboxes
```

このコマンドを実行すると:
- 利用可能なすべてのメールボックス（フォルダ）が表示されます
- ドラフトフォルダと思われるフォルダには `[DRAFTS FOLDER]` マークが付きます
- 表示されたフォルダ名を`config/config.json`の`draftsFolder`に設定してください

### 定期実行（Windowsタスクスケジューラ例）

PowerShellスクリプト（.ps1）経由で実行する場合:

- プログラム/スクリプト: `powershell.exe`
- 引数: `-ExecutionPolicy Bypass -File "C:\...\...\ROOT\scripts\run.ps1"`
- 作業フォルダー: `C:\...\...\ROOT`

Windowsタスクスケジューラで手動登録してください。

---

## CSV仕様

### 必須カラム
- `Email`: 宛先メールアドレス
- `Name`: 宛先名（表示名）

### 任意カラム
- `Company`: 会社名

### フォーマット例

```csv
Email,Name,Company
user1@example.com,山田 太郎,株式会社サンプル
user2@example.com,佐藤 花子,テスト会社
user3@example.com,鈴木 一郎,
```

---

## テンプレート仕様

- ファイル形式: テキストファイル（`.txt`）
- エンコーディング: UTF-8
- 変数形式: `{{変数名}}`（二重波括弧）
- 条件分岐: `{{#if 変数名}}...{{/if}}`
- **URLハイパーリンク**: テキスト内のURL（`http://`, `https://`, `www.`で始まる）は自動的にリンク化されます

### 利用可能な変数
- `{{Name}}`: 宛先名
- `{{Email}}`: メールアドレス
- `{{Company}}`: 会社名（未指定時は空文字）

### テンプレート例

```
{{#if Company}}{{Company}}
{{/if}}{{Name}} 様

いつもお世話になっております。

詳細は https://example.com をご確認ください。
または www.example.com もご覧ください。

以上、よろしくお願いいたします。
```

### URLハイパーリンク機能

テンプレート内のURLは自動的にクリック可能なリンクに変換されます：

- `https://example.com` → リンク化
- `http://example.com` → リンク化
- `www.example.com` → `https://www.example.com`としてリンク化
- `blog.example.com` → `https://blog.example.com`としてリンク化
- `api.example.com` → `https://api.example.com`としてリンク化
- `subdomain.example.org` → `https://subdomain.example.org`としてリンク化
- その他のサブドメイン形式も自動検出してリンク化

メールは`multipart/alternative`形式で生成され、HTML対応メーラーではリンク付きで表示され、非対応メーラーではプレーンテキストで表示されます。

HTMLリンク機能を無効にする場合は、`config/config.json`で`"enableHtmlLinks": false`を設定してください。

---

## 重複防止機能

同じメール下書きが繰り返し生成されないよう、処理済みレコードを`logs/processed.jsonl`に記録します。

- Email + Subject + Bodyのハッシュ値で重複判定
- 設定ファイルの`duplicateCheck.enabled`で有効/無効を切り替え可能
- テンプレートやCSVを変更した場合、必要に応じて`logs/processed.jsonl`をクリア

---

## 注意・セキュリティ

- `config/config.json`・`data/*.csv`・`logs/`は**必ず.gitignore**してください
- パスワード等はサンプルから書き換え、公開しないでください
- エラー時はログに記録、致命的エラー時のみ非ゼロ終了

---

## コントリビューション

バグ報告・機能要望・プルリク歓迎です。  
設定ファイルや個人情報は公開しないようご注意ください。

---

## 参考

- 本体実装: `src/main.ts`
- 設定例: `config/config.sample.json`
- 詳細仕様: `node_imap_draft_spec.md`
