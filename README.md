# Snorql — SPARQL Explorer UI

SPARQL エンドポイントを手軽に操作できるブラウザベースのクエリ UI です。
[SNORQL](https://github.com/kurtjx/SNORQL) をベースに、Japan Search 向けに拡張・再構成しています。

## 主な機能

- **CodeMirror エディタ** — シンタックスハイライト・補完付きの SPARQL クエリ入力
- **複数の結果表示形式** — テーブル・JSON・XML から選択
- **集約クエリ展開** — プロパティ値の集約やリソース探索
- **Leaflet 地図表示** — 座標データを含む結果を地図上にプロット
- **複数エンドポイント対応** — サブフォルダごとに設定を分離

## ディレクトリ構成

`docs/` が GitHub Pages の公開ルートです。

```
.
├── docker-compose.yml        # Fuseki 起動用
├── FUSEKI_CHANGES.md         # Fuseki 対応の変更メモ
└── docs/                     # GitHub Pages 公開ルート
    ├── index.html            # ランディングページ（エンドポイント一覧）
    ├── css/
    │   └── snorql-modern.css # スタイルシート
    ├── js/
    │   ├── sparql.js         # SPARQL 通信
    │   ├── snorql.js         # Snorql コア UI
    │   ├── snorql_ldb.js     # 拡張機能（集約・地図等）
    │   └── util.js           # ユーティリティ
    ├── img/
    │   ├── link.png          # 外部リンクアイコン
    │   └── spinner.gif       # ローディングスピナー
    ├── jps/                  # Japan Search (Virtuoso)
    ├── dydra/                # UT Digital Archives (Dydra)
    ├── estat/                # e-Stat 統計LOD (Oracle RDF)
    └── fuseki/               # ローカル Fuseki (テスト)
```

各エンドポイントフォルダには以下の 4 ファイルがあります:

| ファイル | 用途 |
|---|---|
| `index.html` | エンドポイント用 HTML（共通 JS/CSS を `../js/`, `../css/` から読み込み） |
| `snorql_def.js` | エンドポイント URL、デフォルトクエリ、表示設定 |
| `snorql_examples.js` | サイドバーに表示するサンプルクエリ |
| `namespaces.js` | SPARQL プレフィクス定義 |

## 使い方

### ローカルで動作確認

```bash
python3 -m http.server -d docs/
```

ブラウザで http://localhost:8000/ を開くとランディングページが表示されます。

### GitHub Pages

リポジトリの Settings → Pages で Source を `docs/` に設定してください。

### Fuseki での利用

Docker Compose で Fuseki を起動できます。

```bash
docker compose up -d
```

Fuseki 管理画面: http://localhost:3030/

> **注意**: `docker-compose.yml` の `ADMIN_PASSWORD=admin` は開発用です。本番環境では必ず変更してください。

Fuseki 起動後、ランディングページから「Local Fuseki (Test)」を選択するか、`docs/fuseki/index.html` を直接開いてください。

## エンドポイント設定早見表

各エンドポイント種別の `snorql_def.js` での `home` 設定:

| 種別 | `endpoint_type` | `is_virtuoso` | その他 |
|---|---|---|---|
| Virtuoso | `"virtuoso"` | `"default"` | `describe_as_construct: true` |
| Dydra | `"any"` | `"default"` | — |
| Fuseki | `"fuseki"` | (未設定) | — |
| Oracle RDF | `"any"` | `"default"` | `describe_as_select: true` |

- `is_virtuoso: "default"` — `output=json` パラメータを送信（SPARQL Results JSON を返すエンドポイント向け）
- `describe_as_construct` — DESCRIBE の代わりに CONSTRUCT を使用（Virtuoso の DESCRIBE エラー回避）
- `describe_as_select` — DESCRIBE/CONSTRUCT の JSON 応答が不可なエンドポイント向け

## 新しいエンドポイントを追加する

1. 既存のサブフォルダ（用途が近いもの）をコピー:
   ```bash
   cp -r docs/fuseki/ docs/myendpoint/
   ```

2. `snorql_def.js` を編集:
   - `_endpoint` — SPARQL エンドポイント URL
   - `_poweredByLink` / `_poweredByLabel` — フッターのリンク
   - `endpoint_type` / `is_virtuoso` — 上記早見表を参照
   - `relpath` — `"../img/"` のまま（変更不要）

3. `snorql_examples.js` にサンプルクエリを記述

4. `namespaces.js` に必要なプレフィクスを追加

5. `docs/index.html` のエンドポイントグリッドにカードを追加

## ライセンス

[Apache License 2.0](LICENSE)

## 謝辞

- [SNORQL](https://github.com/kurtjx/SNORQL) — Richard Cyganiak / kurtjx
- [snorql_ldb.js](https://www.kanzaki.com/) — @masaka (Japan Search 向け拡張)
- [CodeMirror](https://codemirror.net/) — SPARQL エディタ
- [Leaflet](https://leafletjs.com/) — 地図表示
