////// Query examples for UT Digital Archives HPDB (Dydra)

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
		"mlabel": ["プロパティ一覧", "List all properties used in the dataset"],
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
		"mlabel": ["ラベルでリソースを検索", "Find resources by label"],
		"query" :
`SELECT ?s ?label WHERE {
	?s rdfs:label ?label .
}
LIMIT 50
`,
		"ns" : []
	},
	{
		"mlabel": ["OPTIONAL句の例", "OPTIONAL example"],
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
		"mlabel": ["ASKの例（owl:Classが存在するか）", "ASK example (owl:Class exists?)"],
		"query" :
`ASK {
	?s a owl:Class .
}
`,
		"ns" : []
	}
];
