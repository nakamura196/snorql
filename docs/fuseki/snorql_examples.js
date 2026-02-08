////// Query examples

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
		"mlabel": ["クラス（型）別リソース数。集約クエリの例。", "Count resources by type. An example of aggregation."],
		"query" :
`SELECT ?type (COUNT(?s) AS ?count) WHERE {
	?s a ?type .
} GROUP BY ?type
ORDER BY DESC(?count)
`,
		"ns" : []
	},
	{
		"mlabel": ["プロパティ一覧。使用されているプロパティを確認。", "List all properties used in the dataset."],
		"query" :
`SELECT DISTINCT ?p WHERE {
	?s ?p ?o .
}
ORDER BY ?p
`,
		"ns" : []
	},
	{
		"mlabel": ["名前付きグラフ一覧", "List named graphs"],
		"query" :
`SELECT DISTINCT ?g WHERE {
	GRAPH ?g { ?s ?p ?o }
}
`,
		"ns" : []
	},
	{
		"mlabel": ["ラベルでリソースを検索（FILTER）", "Find resources by label (FILTER)"],
		"query" :
`SELECT ?s ?label WHERE {
	?s rdfs:label ?label .
	FILTER(CONTAINS(?label, "keyword"))
}
LIMIT 50
`,
		"ns" : []
	},
	{
		"mlabel": ["OPTIONAL句の例。ラベルがある場合は取得。", "OPTIONAL example. Fetch label if available."],
		"query" :
`SELECT ?s ?type ?label WHERE {
	?s a ?type .
	OPTIONAL { ?s rdfs:label ?label }
}
LIMIT 100
`,
		"ns" : []
	},
	{
		"mlabel": ["DESCRIBEの例。特定リソースの全プロパティを取得。", "DESCRIBE example. Get all properties of a specific resource."],
		"query" :
`DESCRIBE <http://example.org/person1>
`,
		"ns" : []
	},
	{
		"mlabel": ["CONSTRUCTの例。特定のパターンのトリプルを生成。", "CONSTRUCT example. Build triples from a pattern."],
		"query" :
`CONSTRUCT {
	?s rdfs:label ?label .
	?s a ?type .
} WHERE {
	?s rdfs:label ?label ;
		a ?type .
}
LIMIT 50
`,
		"ns" : []
	},
	{
		"mlabel": ["ASKの例。特定のパターンが存在するか確認。", "ASK example. Check if a pattern exists."],
		"query" :
`ASK {
	?s a owl:Class .
}
`,
		"ns" : []
	}
];
