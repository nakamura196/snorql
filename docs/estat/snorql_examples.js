////// Query examples for e-Stat (Fuseki)

//additional namespaces (not defined in namespaces.js) to use in examples
Snorqldef.example_ns = {
	"dct": "http://purl.org/dc/terms/",
	"dc": "http://purl.org/dc/elements/1.1/",
	"qb": "http://purl.org/linked-data/cube#",
	"sdmx": "http://purl.org/linked-data/sdmx/2009/measure#",
	"sdmx-dim": "http://purl.org/linked-data/sdmx/2009/dimension#",
	"estat": "http://data.e-stat.go.jp/lod/ontology/",
	"estat-prop": "http://data.e-stat.go.jp/lod/property/"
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
		"mlabel": ["データセット一覧", "List datasets"],
		"query" :
`SELECT ?dataset ?title WHERE {
	?dataset a qb:DataSet .
	OPTIONAL { ?dataset rdfs:label ?title }
}
LIMIT 50
`,
		"ns" : ["qb"]
	},
	{
		"mlabel": ["統計データの観測値を取得", "Get statistical observations"],
		"query" :
`SELECT ?obs ?area ?time ?value WHERE {
	?obs a qb:Observation ;
		sdmx-dim:refArea ?area ;
		sdmx-dim:timePeriod ?time ;
		sdmx:obsValue ?value .
}
LIMIT 50
`,
		"ns" : ["qb", "sdmx", "sdmx-dim"]
	},
	{
		"mlabel": ["地域別データ件数", "Count data by area"],
		"query" :
`SELECT ?area (COUNT(?obs) AS ?count) WHERE {
	?obs a qb:Observation ;
		sdmx-dim:refArea ?area .
} GROUP BY ?area
ORDER BY DESC(?count)
LIMIT 30
`,
		"ns" : ["qb", "sdmx-dim"]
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
		"mlabel": ["ラベルでリソースを検索", "Find resources by label"],
		"query" :
`SELECT ?s ?label WHERE {
	?s rdfs:label ?label .
	FILTER(CONTAINS(?label, "人口"))
}
LIMIT 50
`,
		"ns" : []
	}
];
