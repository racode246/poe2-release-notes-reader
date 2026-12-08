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
| Anthropic API キー (利用者が設定で入力したとき) | 日本語訳のために Claude API を呼び出す |
| 設定 (翻訳モデル、自動でリーダー表示にするか) | 設定を覚えておく |
| 翻訳結果 | 同じ記事を再翻訳せずに表示する |
| ゲーム用語集 (poe2db / poedb から取得した公開データ) | 翻訳で正しい用語を使う |

### 外部への通信

| 通信先 | 送る内容 | いつ |
|---|---|---|
| `pathofexile2.com` | 開いている記事の本文の取得リクエスト | 記事ページを開いたとき |
| `poe2db.tw`, `poedb.tw` (および各 CDN) | 公開されている検索用データの取得リクエスト。利用者の情報は含めません | 用語集がないとき、または 7 日以上古いとき |
| `api.anthropic.com` (Anthropic 社の Claude API) | 利用者の API キー、リリースノートの本文、関連するゲーム用語 | 利用者が「翻訳を開始」を押したときだけ |

Claude API へ送った内容は、Anthropic 社の規約とプライバシーポリシーに従って扱われます。API キーを設定しなければ、Anthropic 社への通信は行いません。

### 情報の削除

- 翻訳結果は、設定画面の「保存済みの翻訳を消去」で削除できます。
- API キーは、設定画面で入力欄を空にして保存すると削除できます。
- 本拡張機能を Chrome から削除すると、保存した情報はすべて削除されます。

### 第三者への提供

上の表の通信を除き、情報を第三者に提供・販売しません。

### 問い合わせ

<!-- TODO: 公開前に連絡先 (メールアドレスまたは issue ページの URL) を書く -->

---

## English

PoE2 Release Notes Reader ("the extension") is an unofficial Chrome extension that shows Path of Exile 2 release notes in a readable layout.

**The developer receives nothing.** The extension sends no data to any server run by the developer and contains no analytics, advertising or tracking.

**Stored in your browser only** (`chrome.storage.local`): your Anthropic API key (if you enter one), your settings, saved translations, and a game-term glossary built from public poe2db / poedb data.

**Network requests:**

- `pathofexile2.com` — fetches the article you are viewing.
- `poe2db.tw`, `poedb.tw` and their CDNs — fetches public search-index files to build the glossary. No user data is included.
- `api.anthropic.com` (Anthropic's Claude API) — only when you press "翻訳を開始" (start translation): sends your API key, the release-note text and related game terms. That data is handled under Anthropic's terms and privacy policy. Without an API key, nothing is sent to Anthropic.

**Deleting data:** clear saved translations or the API key on the settings page; uninstalling the extension removes everything.

**Sharing:** apart from the requests above, no data is shared with or sold to third parties.

**Contact:** <!-- TODO: add a contact (email address or issue page URL) before publishing -->
