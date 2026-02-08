# Fuseki対応 変更点まとめ

## Fuseki の起動（Docker）

`docker-compose.yml` を用意し、Docker で Fuseki を起動する。

```yaml
services:
  fuseki:
    image: stain/jena-fuseki
    container_name: fuseki
    ports:
      - "3030:3030"
    environment:
      - ADMIN_PASSWORD=admin
      - FUSEKI_DATASET_1=test
    volumes:
      - fuseki-data:/fuseki

volumes:
  fuseki-data:
```

```bash
# 起動
docker compose up -d

# テストデータ投入（例）
curl -X POST 'http://localhost:3030/test/data' \
  -H 'Content-Type: text/turtle' \
  --data-binary @testdata.ttl

# 管理UI: http://localhost:3030/
# SPARQLエンドポイント: http://localhost:3030/test/sparql
```

snorql の `snorql_def.js` で以下を設定：

```javascript
_endpoint: "http://localhost:3030/test/sparql",
```

---

## 問題1: DESCRIBE / CONSTRUCT のレスポンス形式

### 背景

SPARQL の `DESCRIBE` / `CONSTRUCT` クエリにおいて、エンドポイントごとにレスポンス形式が異なる。

| エンドポイント | DESCRIBE のレスポンス形式 | Accept ヘッダの尊重 |
|---|---|---|
| **Virtuoso** | SPARQL Query Results JSON (独自拡張) | - |
| **Dydra** | SPARQL Query Results JSON (独自拡張) | - |
| **Fuseki** | RDF形式 (Turtle, RDF/JSON 等) ← W3C仕様準拠 | `output=` パラメータが優先 |

snorql は Virtuoso/Dydra の挙動を前提としていたため、Fuseki では DESCRIBE 結果をパースできなかった。

### 根本原因

1. `sparql.js` が常に `output=json` を URL パラメータに付与
2. Fuseki は `output=json` を解釈し、Accept ヘッダを無視して **JSON-LD** を返す
3. snorql の `JsonRDFFormatter` は **RDF/JSON** 形式を期待 → 形式不一致でパース失敗

### 正しい挙動の確認

```
# output パラメータなしで Accept ヘッダのみ → RDF/JSON が返る（期待通り）
curl -H 'Accept: application/rdf+json' \
  'http://localhost:3030/test/sparql?query=DESCRIBE+<http://example.org/person1>'
→ Content-Type: application/rdf+json ✓

# output=json が付くと → JSON-LD が返る（snorql が期待する形式と異なる）
curl -H 'Accept: application/rdf+json' \
  'http://localhost:3030/test/sparql?output=json&query=DESCRIBE+<http://example.org/person1>'
→ Content-Type: application/ld+json ✗
```

### 変更内容

#### 1-1. `sparql.js` — `queryParameters()`

```diff
 // specify JSON output (currently output= supported by latest Joseki) (or other output)
-urlQueryString += 'output=' + _output + '&';
+if(_output) urlQueryString += 'output=' + _output + '&';
```
**理由**: `_output` が空文字の場合、`output=` パラメータを送信しない。Accept ヘッダによる content negotiation を有効にするため。

#### 1-2. `sparql.js` — `_querySuccess()`

```diff
+var isJson = _output == 'json' || (xhr.getResponseHeader('Content-Type') || '').match(/json/i);
 this._doCallback(arg.callback, 'success', arg.transformer(
-    _output == 'json' ? (JSON.parse(xhr.responseText) ||
+    isJson ? (JSON.parse(xhr.responseText) ||
         {"status": "error", "response": xhr.responseText} ) : xhr.responseText
 ));
```
**理由**: `output` パラメータを送信しない場合でも、レスポンスの Content-Type が JSON を含んでいれば JSON.parse する。Fuseki が `application/rdf+json` で返した場合にも正しくパースできる。

#### 1-3. `snorql.js` — `set_qtype_params()` DESCRIBE/CONSTRUCT ケース

```diff
-if(!this.homedef.is_virtuoso) qparam.accept = "application/rdf+json,jsonapplication/json";
+if(!this.homedef.is_virtuoso){
+    qparam.accept = "application/rdf+json,application/json";
+    qparam.output = "";  //do not send output param; rely on Accept header for Fuseki
+}
```
**理由**:
- Accept ヘッダの typo を修正 (`jsonapplication/json` → `,application/json`)
- `output` を空文字に設定し、Fuseki に `output=json` を送らないようにする
- これにより Fuseki は Accept ヘッダの `application/rdf+json` を見て RDF/JSON 形式で返す

#### 1-4. `snorql.js` — `set_service()`

```diff
-if(output) service.setOutput(output);
+if(output !== undefined) service.setOutput(output);
```
**理由**: `output` が空文字 `""` の場合も `setOutput()` を呼び出す必要がある。`if(output)` だと空文字は falsy で `setOutput` が呼ばれず、デフォルトの `'json'` のままになってしまう。

#### 1-5. `snorql_def.js` — エンドポイント種別

```diff
-endpoint_type: "virtuoso",
+endpoint_type: "fuseki", // virtuoso|fuseki|any
```
**理由**: `endpoint_type` が `"virtuoso"` の場合、`is_virtuoso` フラグが `true` になり、上記の Accept ヘッダ設定がスキップされる。Fuseki では `"fuseki"` または `"any"` を設定する。

---

## 問題2: PREFIX 宣言の必要性（rdfs:label 等）

### 背景

DESCRIBE 表示後、snorql_ldb.js 内の `GnrQueryHandler` はラベル取得や関連リソース検索のために補助的な SPARQL クエリを発行する。これらのクエリでは `rdfs:label`、`schema:name` 等のプレフィックス名を使用している。

| エンドポイント | PREFIX 宣言 |
|---|---|
| **Virtuoso** | `rdfs:`, `owl:` 等の主要プレフィックスを**暗黙的に解決**（宣言不要） |
| **Fuseki** | すべてのプレフィックスに**明示的な PREFIX 宣言が必要**（W3C仕様準拠） |

### エラー内容

```
HTTP 400 Bad Request
Parse error: Unresolved prefixed name: rdfs:label
```

Fuseki は `PREFIX rdfs: <...>` 宣言なしで `rdfs:label` を含むクエリを受け取ると、パースエラーを返す。

### 変更内容

#### 2-1. `snorql_ldb.js` — `GnrQueryHandler.set_service()`

```diff
 set_service: function(method){
     if(!this.service){
         this.service = new SPARQL.Service(this.endpoint);
         this.service.setMethod(method || "GET");
         this.service.setRequestHeader("Accept", "application/sparql-results+json,*/*");
         this.service.setOutput("json");
+        //register common prefixes so Fuseki can resolve them
+        var ns = this.app.snql._namespaces;
+        for(var pfx in ns) this.service.setPrefix(pfx, ns[pfx]);
     }
     return this.service;
 },
```
**理由**: `sparql.js` の `SPARQL.Service.setPrefix()` で名前空間を登録すると、クエリ送信時に自動的に `PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>` 等の宣言が先頭に付与される。`namespaces.js` に定義された全プレフィックスを登録することで、すべての補助クエリが Fuseki でも正しく動作する。

#### 2-2. `snorql_ldb.js` — `set_uri()` null ガード

```diff
 set_uri: function(qname){
+    if(!qname) return "";
     var nslocal = qname.split(":");
```
**理由**: `snorql_def.js` のジオ設定で未定義のプロパティ（例: `geo.strctprop`）が `undefined` として渡された場合に `split()` で TypeError が発生していた。null ガードを追加し、空文字を返す。

---

## データの流れ（修正後）

```
[SELECT クエリ]
  → Accept: application/sparql-results+json (従来通り)
  → output=json パラメータあり
  → Fuseki: SPARQL Results JSON で返す ✓

[DESCRIBE クエリ (is_virtuoso=false)]
  → Accept: application/rdf+json,application/json
  → output パラメータなし（空文字）
  → Fuseki: Accept ヘッダに従い RDF/JSON で返す ✓
  → sparql.js: Content-Type に json を含むので JSON.parse ✓
  → JsonRDFFormatter: json.results がないので RDF/JSON としてそのまま処理 ✓

[DESCRIBE クエリ (is_virtuoso=true)]
  → Accept ヘッダ設定なし（従来通り）
  → output=json パラメータあり
  → Virtuoso: SPARQL Results JSON で返す ✓
  → JsonRDFFormatter: json.results があるので toRDFJson() で変換 ✓

[補助クエリ（ラベル取得等）]
  → GnrQueryHandler.set_service() で PREFIX 宣言を自動付与
  → Fuseki: プレフィックス解決可能 ✓
```

---

## 問題3: 複数エンドポイント対応 — `is_virtuoso` と `endpoint_type` の役割分離

### 背景

JPS (Virtuoso)、Dydra、Fuseki (e-Stat) の各エンドポイントをサブディレクトリで動作させる際、`is_virtuoso` フラグが2つの異なる役割を兼ねていた：

1. **レスポンス形式の制御**（`snorql.js` `set_qtype_params`）: truthy なら `output=json` を送信、falsy なら `Accept: application/rdf+json` を送信
2. **Virtuoso 固有ディレクティブの付与**（`util.js` `preamble`）: truthy なら `define sql:describe-mode "CBD"` や `define input:default-graph-exclude` を付与

| エンドポイント | `output=json` が必要 | Virtuoso `define` が必要 |
|---|---|---|
| **JPS (Virtuoso)** | Yes | 一部（CBD は不要、exclude は有効） |
| **Dydra** | Yes | **No**（`define` を送るとパースエラー） |
| **Fuseki** | No（Accept ヘッダで制御） | No |

### 問題の詳細

Dydra に `is_virtuoso: "default"` を設定すると、`output=json` は正しく送信されるが、preamble が Virtuoso 固有の `define input:default-graph-exclude` も付与してしまい、Dydra が 400 エラーを返す：

```
HTTP Status: 400 (Bad Request):
failed to parse after 'define' at offset 0 on line 1.
define input:default-graph-exclude <http://www.openlinksw.com/schemas/virtrdf#>
```

### 変更内容

#### 3-1. `util.js` — `preamble()` のガード条件変更

```diff
-if(!is_virtuoso) return query;
+//Virtuoso-specific define directives only for actual Virtuoso endpoints. 2026-02-08
+if(Snorqldef.home?.endpoint_type !== "virtuoso") return query;
```

**理由**: `define` ディレクティブは Virtuoso 固有の機能であり、`endpoint_type === "virtuoso"` の場合のみ付与すべき。`is_virtuoso` フラグはレスポンス形式の制御に専念させる。

#### 3-2. `util.js` — `preamble()` に `describe_as_construct` 機能追加

```diff
 preamble: function(query, qtype, is_virtuoso){
+    //convert DESCRIBE to CONSTRUCT when endpoint does not support DESCRIBE. 2026-02-08
+    if(qtype === "DESCRIBE" && Snorqldef.home?.describe_as_construct){
+        var m = query.match(/\bDESCRIBE\s+(<[^>]+>)/i);
+        if(m) query = query.replace(/\bDESCRIBE\s+<[^>]+>/i,
+            "CONSTRUCT { " + m[1] + " ?p ?o } WHERE { " + m[1] + " ?p ?o }");
+    }
```

**理由**: JPS の Virtuoso は DESCRIBE クエリでサーバーエラー（SR452）を返す。`describe_as_construct: true` を設定すると、DESCRIBE を等価な CONSTRUCT に自動変換する。`\b` ワードバウンダリを使用し、PREFIX 宣言が先頭にある場合でもマッチする。

### 設定の整理

| 設定 | 用途 | 影響箇所 |
|---|---|---|
| `endpoint_type` | Virtuoso `define` ディレクティブの制御 | `util.js` `preamble()` |
| `is_virtuoso` | レスポンス形式（`output=json` vs Accept ヘッダ） | `snorql.js` `set_qtype_params()` |
| `describe_as_construct` | DESCRIBE → CONSTRUCT 自動変換 | `util.js` `preamble()` |

### 各エンドポイントの設定

```javascript
// JPS (Virtuoso) — jps/snorql_def.js
endpoint_type: "virtuoso",
is_virtuoso: "default",         // output=json、CBD なし
describe_as_construct: true,    // DESCRIBE → CONSTRUCT 変換

// Dydra — dydra/snorql_def.js
endpoint_type: "any",
is_virtuoso: "default",         // output=json（SPARQL Results JSON 互換）

// Fuseki (e-Stat) — fuseki/snorql_def.js
endpoint_type: "fuseki",
// is_virtuoso: false (自動)    // Accept ヘッダで content negotiation

// ローカル Fuseki — snorql_def.js (ルート)
endpoint_type: "fuseki",
// is_virtuoso: false (自動)
```

### データの流れ（最終版）

```
[DESCRIBE (endpoint_type: "virtuoso", is_virtuoso: "default")]
  → preamble: endpoint_type === "virtuoso" → 進入
  → is_virtuoso === "default" → CBD なし
  → describe_as_construct: true → CONSTRUCT に変換
  → output=json → Virtuoso: SPARQL Results JSON ✓

[DESCRIBE (endpoint_type: "any", is_virtuoso: "default")]
  → preamble: endpoint_type !== "virtuoso" → 即 return（define なし）
  → output=json → Dydra: SPARQL Results JSON ✓

[DESCRIBE (endpoint_type: "fuseki", is_virtuoso: false)]
  → preamble: endpoint_type !== "virtuoso" → 即 return
  → Accept: application/rdf+json → Fuseki: RDF/JSON ✓

[SELECT (endpoint_type: "any")]
  → preamble: endpoint_type !== "virtuoso" → 即 return（define なし）
  → Dydra: エラーなし ✓
```
