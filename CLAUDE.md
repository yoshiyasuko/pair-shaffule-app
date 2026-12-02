# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## プロジェクト概要

Google Apps Script (GAS) のWebアプリ。Google スプレッドシートの「Members」シートからメンバーリストを読み込み、ランダムにペアを生成してカードめくりアニメーションで発表する。

## ブランチ戦略

GitHub Flow を採用。`main` ブランチが常にデプロイ可能な状態を維持し、機能追加・修正はフィーチャーブランチからPRを通じて `main` にマージする。

## デプロイ

**clasp** (Command Line Apps Script) を使用してローカル開発・デプロイを行う。Node.js のバージョンは **mise** で管理し、リポジトリ直下の `.node-version` で固定する（CI の `actions/setup-node` も同じファイルを参照）。ビルド、リンター、テストフレームワークは未導入。

```bash
clasp push          # ローカルファイルをGASにプッシュ
clasp pull          # GASからリモートの変更を取得
clasp deploy        # 新しいデプロイを作成
clasp open          # GASエディタで開く
clasp open --webapp # デプロイ済みWebアプリを開く
```

### CI/CD 自動デプロイ

GitHub Actionsにより、mainブランチへのPRマージ時（`src/`配下に変更がある場合のみ）に自動でproductionデプロイが実行される。手動実行（workflow_dispatch）も可能。認証にはOAuthリフレッシュトークンを使用（GitHub Secretsに `CLASPRC_JSON`・`CLASP_JSON`・`GAS_DEPLOYMENT_ID` を設定）。

デプロイ名はセマンティックバージョニングに基づく `vX.Y.Z: <PRタイトル>` 形式。バージョンは最新の `v*` git タグを基準に、PRタイトル（Conventional Commits）の type から自動判定して上げる（`type!:` / `type(scope)!:` → major、`feat:` → minor、それ以外 → patch）。タグが無い場合は v1.0.0（アーカイブ済みの初回production）を起点とする。デプロイ成功後に `vX.Y.Z` タグと自動生成ノート付き GitHub Release を作成する（失敗時はタグを作らない）。手動実行では `bump`（patch/minor/major）と `summary`（デプロイ名の説明部分。空なら最新のマージ済みPRタイトル）を入力する。連続マージ時の番号衝突を防ぐため `concurrency` で直列化している。ローカルの `/deploy` スキルは従来どおり自由記述のデプロイ名を付けるため、productionの名前を揃えたい場合は CI 経由のデプロイを推奨する。

## アーキテクチャ

- **src/server/Code.js** — サーバーサイドGAS関数。`doGet()`でWebアプリを配信。`getEmployeeList()`でスプレッドシートからメンバーリストを取得（A列=チェックボックス有効、B列=名前）。`getSpreadsheetUrl()`でメンバーリストのスプレッドシートURLを返却。`exportPairsToSpreadsheet()`でテンプレートスプレッドシート内の「【テンプレ】」プレフィックス付きシートをコピーし、同一スプレッドシート内にペア結果を出力（シート名は当月を含む2ヶ月間の「xx年x-x月」形式（年跨ぎは「xx年12月-xx年1月」）、一番左に配置）。ヘッダー行は先頭5行から「執筆者1」「執筆者2」を含む行を検出し、その直下に1ペア1行で「執筆者1」「執筆者2」列へ名前を書き込む（お一人様は「執筆者2」に「-」）。「組」列はシート側で自動採番されるため触らない。スクリプトプロパティ: `SPREADSHEET_ID`（メンバーリスト）、`EXPORT_TEMPLATE_SPREADSHEET_ID`（エクスポート用テンプレート）。
- **src/client/Index.html** — メインHTMLテンプレート。GASの`include()`ヘルパーでCSS/JSをインライン展開。
- **src/client/Stylesheet.html** — 全CSS（`<?!= include('client/Stylesheet'); ?>`でインライン化）。
- **src/client/JavaScript.html** — 全クライアントサイドJS（`<?!= include('client/JavaScript'); ?>`でインライン化）。単一のIIFEで、状態管理・Fisher-Yatesシャッフル・ペア生成・カード描画・Web Audio API効果音・Canvas紙吹雪アニメーションを含む。
- **src/appsscript.json** — GASマニフェスト（タイムゾーン: Asia/Tokyo、ランタイム: V8、Webアプリアクセス: MYSELF、OAuthスコープ: spreadsheets・drive）。
- **.clasp.json** — clasp設定（スクリプトID、`rootDir: "src"`）。gitignore 対象。
- **.node-version** — mise が読む Node.js のバージョン固定ファイル。CI もこのファイルを参照する。
- **.github/workflows/deploy.yml** — GitHub Actionsワークフロー。mainへのPRマージ時（`src/`配下の変更時のみ）にバージョン計算→clasp push→deploy→git タグ・GitHub Release 作成を自動実行。デプロイ名は `vX.Y.Z: <PRタイトル>`。
- **.agents/skills/** — 外部スキル（`find-skills`・`skill-creator`）の実体。`.claude/skills/` からシンボリックリンクで参照される。

## 設計上のポイント

- クライアントからサーバー関数の呼び出しは `google.script.run` パターンを使用。
- 奇数人数の場合、最後に「お一人様」カードが生成され、スポットライト＋ドラムロール演出が入る。
- UIは全て日本語。

## スキル（スラッシュコマンド）

プロジェクト固有スキルは `.claude/skills/` に、汎用スキルは `git-workflow` プラグイン（`claude-code-git-workflow-plugins` リポジトリ）から提供される。`/<スキル名>` で呼び出す。

**汎用スキル**（`git-workflow` プラグイン提供）:

> **初回セットアップが必要**: 以下のコマンドでプラグインをインストールしてください。
> ```
> /plugin marketplace add yoshiyasuko/claude-code-git-workflow-plugins
> /plugin install git-workflow
> /reload-plugins
> ```

| コマンド | 概要 |
|---------|------|
| `/git-workflow:commit` | Conventional Commits形式でコミットを作成。`$ARGUMENTS` で `skip-pre-hooks`/`skip-post-hooks`/`skip-push` モード制御が可能。 |
| `/git-workflow:create-pr` | PRを作成・更新する。未コミット変更の処理からPR作成までを自動化。既存PRがあれば本文を更新する。 |
| `/git-workflow:sync-main` | mainブランチに切り替えて最新化し、リモートで削除済みのローカルブランチをクリーンアップする。 |

**プロジェクト固有スキル**（`.claude/skills/`）:

| コマンド | 概要 |
|---------|------|
| `/deploy` | GASへのproductionデプロイを実行。未コミット変更の検出→commit→git push→clasp push→clasp deployの一連のフローを自動化。 |
| `/preview-deploy` | GASへのプレビューデプロイを作成。productionデプロイとは別に `[PREVIEW]` プレフィックス付きデプロイを作成・管理する。 |
| `/kill-all-preview` | プレビューデプロイを全て削除。`[PREVIEW]` プレフィックス付きデプロイのみを対象とし、productionデプロイには触れない。 |
| `/update-docs` | コード変更後にREADME.md/CLAUDE.mdの更新が必要かを判断し、必要なら更新する。変更がない場合はドキュメントと実態の整合性を検証する。 |
| `/find-skills` | スキルの検索・インストールを支援。`npx skills` CLIを使って外部スキルエコシステムからスキルを発見する。 |
| `/skill-creator` | 新規スキルの作成、既存スキルの改善、eval によるパフォーマンス測定を行う。 |

### スキルフック（`.claude/skill-hooks.md`）

汎用スキルはプロジェクト固有スキルをハードコードせず、`.claude/skill-hooks.md` のライフサイクルフック設定を通じて連携する。これにより汎用スキルをプラグインとして他プロジェクトでも再利用可能にしている。

現在の設定:
- `commit` の `pre-commit` → `update-docs`（コミット前にドキュメント更新チェック）
- `commit` の `post-push` → `deploy`（プッシュ後にデプロイ確認）
- `create-pr` の `post-pr` → `preview-deploy`（PR作成後にプレビューデプロイ確認）

### スキル間の連携

```
/git-workflow:commit → [pre-commit hook] → (プッシュ確認) → [post-push hook]
/deploy → (未コミット検出時) → /git-workflow:commit (skip-push skip-pre-hooks skip-post-hooks) → デプロイ続行
/preview-deploy → (未コミット検出時) → /git-workflow:commit (skip-push skip-pre-hooks skip-post-hooks) → プレビューデプロイ続行
/kill-all-preview → プレビューデプロイの一括削除
/git-workflow:create-pr → (未コミット検出時) → /git-workflow:commit (skip-push skip-post-hooks) → push → PR作成 → [post-pr hook]
```

どちらのデプロイスキルからでも開始でき、必要に応じて `/commit` を呼び出す。
