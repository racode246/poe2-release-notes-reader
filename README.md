# PoE2 Release Notes Reader

Path of Exile 2 公式サイトのリリースノート (`https://pathofexile2.com/community/post/<番号>`) を、読みやすいリーダー表示に置き換える Chrome 拡張機能です。

- セクションを階層 (折りたたみ) で表示し、サイドバーの目次から移動できます
- 新規は緑、変更はオレンジ、不具合修正は青で色分けします
- 単語で絞り込めます (空白区切りで AND 検索、`/` キーで検索欄へ移動)。種類 (新規 / 変更 / 修正) でも絞り込めます
- 原文 / 日本語 / 併記 を切り替えられます。日本語訳は Claude / OpenAI / Gemini のいずれかの API で作り、ゲーム内用語は poe2db (なければ poedb) の日本語名を使います

## インストール

```powershell
npm install
```

```powershell
npm run build
```

1. Chrome で `chrome://extensions` を開き、右上の「デベロッパー モード」をオンにする
2. 「パッケージ化されていない拡張機能を読み込む」で、このフォルダーの `dist` を選ぶ
3. パッチノートのページを開くと、自動でリーダー表示になる (それ以外の記事は右下の「リーダー表示」ボタンで開く)

## 日本語訳を使う

1. リーダー表示の「設定」を開き、翻訳に使うサービスを選んで、その API キーを保存する
2. リーダー表示で「日本語」か「併記」を選び、「翻訳を開始」を押す

| サービス | 既定のモデル | 使う API |
|---|---|---|
| Claude (Anthropic) | `claude-opus-5-5` | Messages API (構造化出力) |
| OpenAI | `gpt-6.2-sol` | Chat Completions (厳密な JSON スキーマ) |
| Gemini (Google) | `gemini-4-hydrogen` | Interactions API (JSON 出力、保存なし) |

- 翻訳には、選んだサービスの API 利用料がかかります。翻訳は「翻訳を開始」を押したときだけ始まります
- 翻訳結果は記事ごとにブラウザーへ保存され、次回からは料金なしで表示されます
- API キーは拡張機能のストレージにだけ保存し、選んだサービスへの翻訳リクエストにだけ使います。キーはサービスごとに別々に保存できます
- モデルは設定で変更できます。候補にないモデル名も直接入力できます
- Claude では、モデルが翻訳を拒否した場合に備え、対応モデルでサーバー側フォールバック (`fallbacks: "default"`) を有効にしています

## 仕組み

| 場所 | 役割 |
|---|---|
| `src/content/main.js` | 記事ページを検出し、サイトの記事 API から本文 (ProseMirror JSON) を取得する |
| `src/content/reader.js` | リーダー表示 (Shadow DOM)。目次・絞り込み・言語切り替え・翻訳の進行 |
| `src/background.js` | 用語集の取得と保存 (7 日ごとに更新)、選んだサービスの API の呼び出し |
| `src/lib/providers.js` | 選べるサービス、既定のモデル、設定の読み方 |
| `src/lib/doc.js` | 本文を「セクション → ブロック → 項目」のモデルに変換する |
| `src/lib/classify.js` | 英語の書き出しから 新規 / 変更 / 修正 を判定する規則表 |
| `src/lib/glossary.js`, `src/lib/poedb.js` | poe2db / poedb の検索用データ (英語版と日本語版) をページ ID で突き合わせて用語集を作る |
| `src/lib/filter.js` | 絞り込みの判定 |
| `src/lib/translate-common.js` | 全サービス共通の指示文・送る内容・結果の検査 |
| `src/lib/translate.js` | Claude への翻訳リクエスト (SDK) |
| `src/lib/translate-http.js` | OpenAI / Gemini への翻訳リクエスト (fetch) |

## 公開する (Chrome ウェブストア)

```powershell
npm run package
```

`release/poe2-release-notes-reader-<バージョン>.zip` ができます。これをデベロッパー ダッシュボードにアップロードします。

- バージョンは `package.json` の `version` だけを書き換えます (ビルド時に manifest へ反映します)
- ストアに入力する文面と申請前の確認項目は [docs/store-listing.md](docs/store-listing.md) にあります
- プライバシーポリシーは [PRIVACY.md](PRIVACY.md) です
- アイコンは `node scripts/make-icons.mjs` で作り直せます

本拡張機能は非公式のファンメイドツールです。Grinding Gear Games、poe2db / poedb、Anthropic、OpenAI、Google とは関係ありません。

## 開発

```powershell
npm test
```

```powershell
node scripts/check-live.mjs
```

`scripts/check-live.mjs` は、実際の poe2db / poedb から用語集を作り、Claude API の代役サーバーに送るリクエストの内容を表示します (API 利用料はかかりません)。
