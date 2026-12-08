# PoE2 Release Notes Reader

Path of Exile 2 公式サイトのリリースノート (`https://pathofexile2.com/community/post/<番号>`) を、読みやすいリーダー表示に置き換える Chrome 拡張機能です。

- セクションを階層 (折りたたみ) で表示し、サイドバーの目次から移動できます
- 新規は緑、変更はオレンジ、不具合修正は青で色分けします
- 単語で絞り込めます (空白区切りで AND 検索、`/` キーで検索欄へ移動)。種類 (新規 / 変更 / 修正) でも絞り込めます
- 原文 / 日本語 / 併記 を切り替えられます。日本語訳は Claude API で作り、ゲーム内用語は poe2db (なければ poedb) の日本語名を使います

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

1. リーダー表示の「設定」を開き、Anthropic API キーを保存する
2. リーダー表示で「日本語」か「併記」を選び、「翻訳を開始」を押す

- 翻訳には Claude API の利用料がかかります。翻訳は「翻訳を開始」を押したときだけ始まります
- 翻訳結果は記事ごとにブラウザーへ保存され、次回からは料金なしで表示されます
- API キーは拡張機能のストレージにだけ保存し、Claude API への翻訳リクエストにだけ使います
- 既定のモデルは `claude-opus-5-5` です。設定で変更できます
- モデルが翻訳を拒否した場合に備え、対応モデルではサーバー側フォールバック (`fallbacks: "default"`) を有効にしています

## 仕組み

| 場所 | 役割 |
|---|---|
| `src/content/main.js` | 記事ページを検出し、サイトの記事 API から本文 (ProseMirror JSON) を取得する |
| `src/content/reader.js` | リーダー表示 (Shadow DOM)。目次・絞り込み・言語切り替え・翻訳の進行 |
| `src/background.js` | 用語集の取得と保存 (7 日ごとに更新)、Claude API の呼び出し |
| `src/lib/doc.js` | 本文を「セクション → ブロック → 項目」のモデルに変換する |
| `src/lib/classify.js` | 英語の書き出しから 新規 / 変更 / 修正 を判定する規則表 |
| `src/lib/glossary.js`, `src/lib/poedb.js` | poe2db / poedb の検索用データ (英語版と日本語版) をページ ID で突き合わせて用語集を作る |
| `src/lib/filter.js` | 絞り込みの判定 |
| `src/lib/translate.js` | 翻訳リクエスト (用語集つき、構造化出力) |

## 公開する (Chrome ウェブストア)

```powershell
npm run package
```

`release/poe2-release-notes-reader-<バージョン>.zip` ができます。これをデベロッパー ダッシュボードにアップロードします。

- バージョンは `package.json` の `version` だけを書き換えます (ビルド時に manifest へ反映します)
- ストアに入力する文面と申請前の確認項目は [docs/store-listing.md](docs/store-listing.md) にあります
- プライバシーポリシーは [PRIVACY.md](PRIVACY.md) です
- アイコンは `node scripts/make-icons.mjs` で作り直せます

本拡張機能は非公式のファンメイドツールです。Grinding Gear Games、poe2db / poedb、Anthropic とは関係ありません。

## 開発

```powershell
npm test
```

```powershell
node scripts/check-live.mjs
```

`scripts/check-live.mjs` は、実際の poe2db / poedb から用語集を作り、Claude API の代役サーバーに送るリクエストの内容を表示します (API 利用料はかかりません)。
