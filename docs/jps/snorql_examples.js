////// Query examples for Japan Search

//additional namespaces (not defined in namespaces.js) to use in examples
Snorqldef.example_ns = {
	"dct": "http://purl.org/dc/terms/",
	"dc": "http://purl.org/dc/elements/1.1/"
};

//list of example queries
Snorqldef.example = [
	{
		"mlabel": ["全トリプルを表示（LIMIT 100）", "List all triples (LIMIT 100)"],
		"query" :
`SELECT * WHERE {
	?s ?p ?o
}
LIMIT 100
`,
		"ns" : []
	},
	{
		"mlabel": ["クラス（型）別リソース数", "Count resources by type"],
		"query" :
`SELECT ?type (COUNT(?s) AS ?count) WHERE {
	?s a ?type .
} GROUP BY ?type
ORDER BY DESC(?count)
`,
		"ns" : []
	},
	{
		"mlabel": ["文化財のタイトルと提供者（LIMIT 50）", "Item titles and providers (LIMIT 50)"],
		"query" :
`SELECT ?item ?title ?provider WHERE {
	?item schema:name ?title ;
		schema:provider ?provider .
}
LIMIT 50
`,
		"ns" : []
	},
	{
		"mlabel": ["作成者で検索（例：葛飾北斎）", "Search by creator (e.g., Hokusai)"],
		"query" :
`SELECT ?item ?title ?creator WHERE {
	?item schema:name ?title ;
		schema:creator ?creator .
	FILTER(CONTAINS(STR(?creator), "北斎") || CONTAINS(STR(?creator), "Hokusai"))
}
LIMIT 50
`,
		"ns" : []
	},
	{
		"mlabel": ["提供者別アイテム数（上位20件）", "Count items by provider (top 20)"],
		"query" :
`SELECT ?provider (COUNT(?item) AS ?count) WHERE {
	?item schema:provider ?provider .
} GROUP BY ?provider
ORDER BY DESC(?count)
LIMIT 20
`,
		"ns" : []
	},
	{
		"mlabel": ["時代情報のあるアイテムを検索", "Find items with temporal information"],
		"query" :
`SELECT ?item ?title ?temporal WHERE {
	?item schema:name ?title ;
		schema:temporal ?temporal .
}
LIMIT 50
`,
		"ns" : []
	},
	{
		"mlabel": ["DESCRIBEの例（特定リソース）", "DESCRIBE example (specific resource)"],
		"query" :
`DESCRIBE <https://jpsearch.go.jp/data/nij-nihonbashi_koshashin-0000000001>
`,
		"ns" : []
	}
];
