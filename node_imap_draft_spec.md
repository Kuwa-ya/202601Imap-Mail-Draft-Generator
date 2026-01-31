# メール下書き自動生成システム 仕様書(開発時参考)

（Node.js + IMAP / Draft生成）

## 1. 目的

CSVで管理された宛先情報および差し込み項目を元に、Node.jsを用いてIMAP経由でメール下書きを自動生成し、Outlook / Webメール上で確認・送信可能な状態にする。  
※本システムは送信は行わず、下書き生成までを責務とする。

## 2. 設計方針

- Outlook COM 等のメーラー依存処理を排除
- IMAPによる標準的なDraft生成
- ヘッドレス実行・サーバー実行を想定
- CSV → テンプレート → MIME → IMAP の単純な流れ
- PowerShellは実行ラッパーに限定

## 3. 全体構成

```
CSV → Node.js（生成）→ IMAP（Drafts）→ メーラー確認
```

## 4. 実行環境

- Node.js 18以上
- IMAP対応メールサーバー（M365 / Gmail 等）
- 認証：App Password

## 5. ディレクトリ構成

既存プロジェクト（IMAPメールバックアップ）の構成を踏襲：

```
root/
├─ src/                # 本体ソース
│  ├─ main.ts          # メイン処理
│  ├─ imapClient.ts    # IMAP接続・操作
│  ├─ templateEngine.ts # テンプレート処理
│  ├─ csvParser.ts     # CSV解析
│  └─ mimeGenerator.ts # MIME生成
├─ config/             # アプリケーション設定ファイル（JSON形式）
│  ├─ config.sample.json    # 設定サンプル（git管理）
│  └─ config.json           # 本番用設定（.gitignore）
├─ templates/          # メール本文テンプレート（テキスト形式）
│  ├─ default.txt      # デフォルトテンプレート（text/plain）
│  └─ *.txt            # その他テンプレート
├─ data/               # CSVデータ
│  ├─ recipients.csv   # 宛先情報（.gitignore推奨）
│  └─ *.csv            # その他CSVファイル
├─ logs/               # ログ出力（.gitignore推奨）
│  ├─ task.log         # 実行ログ
│  └─ processed.jsonl  # 処理済みレコード（重複防止用）
├─ scripts/            # 補助スクリプト
│  └─ run.ps1          # 実行スクリプト
├─ dist/               # ビルド成果物（.gitignore推奨）
├─ package.json
├─ tsconfig.json
├─ README.md
└─ node_imap_draft_spec.md
```

### ディレクトリ説明

- **src/**: TypeScriptソースコード
- **config/**: アプリケーション設定ファイル（JSON形式）
  - `config.json`: IMAP接続情報、送信者情報、使用するテンプレートファイル名などを設定
  - テンプレートファイル自体は`templates/`フォルダに配置
- **templates/**: メール本文テンプレート（テキスト形式、{{変数名}}形式）
  - `config.json`の`template`項目で指定されたファイルを使用
  - 例: `config.json`で`"template": "default.txt"`と指定すると、`templates/default.txt`が使用される
- **data/**: CSV形式の宛先情報
- **logs/**: 実行ログ（テキスト形式）
- **scripts/**: PowerShell実行スクリプト、タスクスケジューラ登録用
- **dist/**: TypeScriptビルド成果物

## 6. CSV仕様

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

### 注意事項
- ヘッダー行必須
- UTF-8エンコーディング推奨
- 空行はスキップ
- エラー行はログに記録し、処理継続

## 7. テンプレート仕様

### 基本仕様
- ファイル形式: テキストファイル（`.txt`）
- エンコーディング: UTF-8
- 変数形式: `{{変数名}}`（二重波括弧）

### 利用可能な変数
- `{{Name}}`: 宛先名（CSVの`Name`）
- `{{Email}}`: メールアドレス（CSVの`Email`）
- `{{Company}}`: 会社名（CSVの`Company`、未指定時は空文字）

### 条件分岐構文
変数が空（未指定・空文字）の場合に該当部分を省略する条件分岐が使用可能：

- `{{#if 変数名}}...{{/if}}`: 変数が存在し空でない場合のみ表示

### テンプレート例

**基本例（Companyが未指定の場合も空行が残る）:**
```
{{Company}}
{{Name}} 様

いつもお世話になっております。

...

以上、よろしくお願いいたします。
```

**条件分岐を使用した例（Companyが未指定の場合はCompany行を省略）:**
```
{{#if Company}}{{Company}}
{{/if}}{{Name}} 様

いつもお世話になっております。

...

以上、よろしくお願いいたします。
```

**条件分岐の動作:**
- CSVで`Company`が指定されている場合: `株式会社サンプル\n山田 太郎 様` のように表示
- CSVで`Company`が未指定・空の場合: `山田 太郎 様` のようにCompany行が省略される

## 8. IMAP仕様

### 接続設定
- プロトコル: IMAP
- ポート: 993（SSL/TLS）または 143（STARTTLS）
- 認証: ユーザー名 + パスワード（App Password推奨）

### 下書き生成処理
1. **フォルダ選択**: 設定ファイルで指定されたDraftsフォルダを開く
   - デフォルト: `Drafts` または `下書き`
   - フォルダ名は設定で切替可能
2. **メッセージ追加**: `APPEND`コマンドでMIMEメッセージを追加
3. **フラグ設定**: `\Draft`フラグを付与（メーラーで下書きとして認識）

### MIME生成仕様
- Content-Type: `text/plain; charset=UTF-8`
- From: 設定ファイルで指定
- To: CSVの`Email`
- Subject: 設定ファイルで指定（テンプレート変数使用可）
- Body: テンプレートから生成

## 9. 処理フロー

### 詳細フロー

1. **初期化**
   - 設定ファイル読込（`config/config.json`）
   - ログ初期化
   - IMAP接続準備

2. **CSV解析**
   - `data/recipients.csv`を読込
   - ヘッダー検証
   - 行ごとにパース

3. **テンプレート読込**
   - `templates/default.txt`（または設定で指定）を読込
   - 変数プレースホルダー・条件分岐構文の検出

4. **処理済みレコード読込**（重複チェックが有効な場合）
   - 処理済みレコードファイル（`logs/processed.jsonl`）を読込
   - メモリ上にハッシュセットを構築（高速検索のため）

5. **メール生成ループ**（CSV各行に対して）
   - **重複チェック**（設定で有効な場合）
     - Email + Subject + Body（テンプレート展開後）のハッシュを計算
     - 処理済みレコードに存在する場合はスキップ
   - 変数置換（`{{変数名}}` → CSV値、未指定時は空文字）
   - 条件分岐処理（`{{#if 変数名}}...{{/if}}`の評価・展開）
   - MIMEメッセージ生成
   - IMAP APPEND実行
   - 処理済みレコードに記録（成功時）
   - 成功/失敗ログ記録

6. **後処理**
   - IMAP切断
   - 処理済みレコードファイルの保存
   - ログ出力
   - 終了コード返却

### エラーハンドリング

- **行単位エラー**: 該当行をスキップし、ログに記録。処理継続
- **重大エラー**: 処理中断、非ゼロ終了コード返却
  - IMAP接続失敗
  - 設定ファイル読込失敗
  - CSVファイル不存在
  - テンプレートファイル不存在

## 10. 設定ファイル仕様

### config.json 構造

```json
{
  "imap": {
    "host": "imap.example.com",
    "port": 993,
    "secure": true,
    "user": "user@example.com",
    "password": "********"
  },
  "draftsFolder": "Drafts",
  "from": {
    "name": "送信者名",
    "email": "sender@example.com"
  },
  "subject": "件名テンプレート（{{Name}}様宛）",
  "template": "default.txt",
  "csv": {
    "path": "data/recipients.csv",
    "encoding": "utf-8"
  },
  "duplicateCheck": {
    "enabled": true,
    "processedFile": "logs/processed.jsonl"
  },
  "verbose": true
}
```

### 設定項目説明
- `imap`: IMAP接続情報
- `draftsFolder`: 下書きフォルダ名（デフォルト: "Drafts"）
- `from`: 送信者情報
- `subject`: 件名（テンプレート変数使用可）
- `template`: 使用するテンプレートファイル名（`templates/`フォルダ内のファイル名を指定）
  - 例: `"default.txt"` → `templates/default.txt`が使用される
- `csv`: CSVファイル設定
- `duplicateCheck`: 重複防止設定
  - `enabled`: 重複チェックを有効化するか（デフォルト: `true`）
  - `processedFile`: 処理済みレコードファイルのパス（デフォルト: `"logs/processed.jsonl"`）
- `verbose`: 詳細ログ出力フラグ

## 11. PowerShellスクリプトの役割

### run.ps1
- Node.js実行
- 作業ディレクトリ設定
- ログ出力（`logs/task.log`）
- エラーハンドリング

Windowsタスクスケジューラでの登録は手動で行ってください。

## 12. ログ仕様

### ログ出力先
- `logs/task.log`: 実行ログ（テキスト形式）
- `logs/processed.jsonl`: 処理済みレコード（重複防止用、JSON Lines形式）

### ログ内容
- 実行開始/終了時刻
- CSV処理行数
- 成功/失敗件数
- スキップ件数（重複チェックでスキップされた件数）
- エラー詳細（該当行、エラーメッセージ）

### 処理済みレコードファイル（processed.jsonl）
重複防止のために、処理済みのメール下書きを記録するファイル。

**フォーマット（JSON Lines形式）:**
```json
{"hash":"abc123...","email":"user@example.com","subject":"件名","processedAt":"2024-01-01T12:00:00Z"}
{"hash":"def456...","email":"user2@example.com","subject":"件名2","processedAt":"2024-01-01T12:01:00Z"}
```

**記録内容:**
- `hash`: Email + Subject + Body（テンプレート展開後）のハッシュ値（SHA-256）
- `email`: 宛先メールアドレス
- `subject`: 件名（テンプレート展開後）
- `processedAt`: 処理日時（ISO 8601形式）

**重複判定ロジック:**
1. CSV各行に対して、Email + Subject + Body（テンプレート展開後）のハッシュを計算
2. `processed.jsonl`内に同じハッシュが存在するかチェック
3. 存在する場合はスキップ、存在しない場合は処理を実行
4. 処理成功後、新しいレコードを`processed.jsonl`に追加

**注意事項:**
- ファイルが大きくなりすぎないよう、定期的なクリーンアップを推奨
- テンプレートやCSVを変更した場合、既存のハッシュと一致しなくなるため、必要に応じてファイルをクリア

## 13. セキュリティ・注意事項

### .gitignore設定
以下のファイル・ディレクトリは必ず`.gitignore`に追加：
- `config/config.json`（本番用設定、パスワード含む）
- `data/*.csv`（宛先情報、個人情報含む）
- `logs/`（実行ログ）
- `dist/`（ビルド成果物）
- `node_modules/`

### セキュリティ推奨事項
- パスワード等の機密情報は設定ファイルに直接記載せず、環境変数やシークレット管理ツールの利用を検討
- CSVファイルには個人情報が含まれるため、適切に管理
- App Passwordはメールアカウント設定で個別に発行し、必要最小限の権限を付与
- ログファイルにも個人情報が含まれる可能性があるため、適切に保護
