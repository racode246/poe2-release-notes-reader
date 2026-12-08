# プライバシーポリシー / Privacy Policy

最終更新: 2026-12-08

## 日本語

PoE2 Release Notes Reader (以下「本拡張機能」) は、Path of Exile 2 公式サイトのリリースノートを読みやすく表示するための非公式の Chrome 拡張機能です。

### 開発者は何も受け取りません

本拡張機能は、開発者のサーバーへ何も送りません。利用状況の計測、広告、追跡は行いません。

### ブラウザーに保存する情報

次の情報を、お使いのブラウザーの拡張機能ストレージ (`chrome.storage.local`) にだけ保存します。

| 情報 | 目的 |
|---|---|
| 翻訳サービス (Anthropic / OpenAI / Google) の API キー (利用者が設定で入力したとき) | 日本語訳のために、選んだサービスの API を呼び出す |
| 設定 (翻訳モデル、自動でリーダー表示にするか) | 設定を覚えておく |
| 翻訳結果 | 同じ記事を再翻訳せずに表示する |
| ゲーム用語集 (poe2db / poedb から取得した公開データ) | 翻訳で正しい用語を使う |

### 外部への通信

| 通信先 | 送る内容 | いつ |
|---|---|---|
| `pathofexile2.com` | 開いている記事の本文の取得リクエスト | 記事ページを開いたとき |
| `poe2db.tw`, `poedb.tw` (および各 CDN) | 公開されている検索用データの取得リクエスト。利用者の情報は含めません | 用語集がないとき、または 7 日以上古いとき |
| 利用者が設定で選んだ翻訳サービス 1 つ: `api.anthropic.com` (Anthropic)、`api.openai.com` (OpenAI)、`generativelanguage.googleapis.com` (Google) のいずれか | そのサービス用の API キー、リリースノートの本文、関連するゲーム用語 | 利用者が「翻訳を開始」を押したときだけ |

翻訳サービスへ送った内容は、そのサービスを提供する会社の規約とプライバシーポリシーに従って扱われます。選んでいないサービスには何も送りません。API キーを設定しなければ、どの翻訳サービスへの通信も行いません。

### 情報の削除

- 翻訳結果は、設定画面の「保存済みの翻訳を消去」で削除できます。
- API キーは、設定画面で入力欄を空にして保存すると削除できます。
- 本拡張機能を Chrome から削除すると、保存した情報はすべて削除されます。

### 第三者への提供

上の表の通信を除き、情報を第三者に提供・販売しません。

### 問い合わせ

GitHub の issue でお問い合わせください: https://github.com/racode246/poe2-release-notes-reader/issues

---

## English

PoE2 Release Notes Reader ("the extension") is an unofficial Chrome extension that shows Path of Exile 2 release notes in a readable layout.

**The developer receives nothing.** The extension sends no data to any server run by the developer and contains no analytics, advertising or tracking.

**Stored in your browser only** (`chrome.storage.local`): your API keys for the translation services (Anthropic / OpenAI / Google, if you enter them), your settings, saved translations, and a game-term glossary built from public poe2db / poedb data.

**Network requests:**

- `pathofexile2.com` — fetches the article you are viewing.
- `poe2db.tw`, `poedb.tw` and their CDNs — fetches public search-index files to build the glossary. No user data is included.
- The one translation service you select in the settings — `api.anthropic.com` (Anthropic), `api.openai.com` (OpenAI) or `generativelanguage.googleapis.com` (Google) — only when you press "翻訳を開始" (start translation): sends your API key for that service, the release-note text and related game terms. That data is handled under that provider's terms and privacy policy. Nothing is sent to a service you have not selected, and without an API key nothing is sent to any of them.

**Deleting data:** clear saved translations or the API key on the settings page; uninstalling the extension removes everything.

**Sharing:** apart from the requests above, no data is shared with or sold to third parties.

**Contact:** open an issue at https://github.com/racode246/poe2-release-notes-reader/issues
