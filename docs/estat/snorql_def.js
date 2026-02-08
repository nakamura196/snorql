//snorql.js / snorql_ldb.js custom configuration
//e-Stat 統計LOD (Oracle RDF) endpoint
var Snorqldef = {
	//@@overrides Snorql class variables
	vars: {
		relpath: "../img/",
		_endpoint: "https://data.e-stat.go.jp/lod/sparql/alldata/query",
		_poweredByLink: "https://data.e-stat.go.jp/lod/",
		_poweredByLabel: "e-Stat 統計LOD",

		default_query: "SELECT * WHERE {\n\t?s ?p ?o\n}\nLIMIT 100",

		more_ns: {
			"dc": "http://purl.org/dc/elements/1.1/",
			"dct": "http://purl.org/dc/terms/",
			"foaf": "http://xmlns.com/foaf/0.1/",
			"wgs84": "http://www.w3.org/2003/01/geo/wgs84_pos#",
			"estat": "http://data.e-stat.go.jp/lod/ontology/",
			"estat-prop": "http://data.e-stat.go.jp/lod/property/",
			"sdmx": "http://purl.org/linked-data/sdmx/2009/measure#",
			"sdmx-dim": "http://purl.org/linked-data/sdmx/2009/dimension#",
			"qb": "http://purl.org/linked-data/cube#"
		}
	},

	home: {
		endpoint_type: "any",
		is_virtuoso: "default",	// truthy: send output=json (Oracle RDF returns SPARQL Results JSON)
		describe_as_select: true,	// Oracle RDF cannot return JSON for DESCRIBE/CONSTRUCT

		submit_selector: "#qsection input[type=button]",
		submit_label: ["クエリ実行", "Run Query"],

		qsection_toggle: null,
		qsection_h2: null,
		use_own_h1: false,
	},

	sqr: {
		rows_option: [10, 20, 50, 100, "any"],
	},

	ldb: {
		fetch_label: true,

		label_prop: "rdfs:label",
		img_prop: null,
		thumb_prop: null,
		geo: {
			prop: "schema:geo",
			locprop: "schema:location"
		},
		proporder: {
			showup: [
				"sdmx:obsValue",
				"qb:dataSet",
				"sdmx-dim:timePeriod",
				"sdmx-dim:refArea",
				"estat-prop:unitMeasure",
				"rdf:value",
				"schema:datePublished",
				"dct:title",
				"rdfs:label",
				"schema:additionalType",
				"rdf:type"
			],
			showdown: []
		},
		propclass: {
			"rdf:type" : "type",
			"dct:title" : "type",
			"sdmx-dim:timePeriod" : "temporal",
			"sdmx-dim:refArea" : "spatial"
		},
		dlink_props: [
			"schema:url",
			"schema:sameAs",
			"rdfs:seeAlso"
		],
		type_info_props: [],
		link_sfx: [],
		showrows: 6,

		use_iiif_viewer: false,
		mapd: "openstreetmap.org",
		maps: {
			"openstreetmap.org": {
				template: ["https://{s}.tile.osm.org/{z}/{x}/{y}.png",
					"https://{s}.tile.osm.org/{z}/{x}/{y}.png"],
				lp: "qparam",
				fillopc: 0.15,
				attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a>'
			}
		},
		ndcld: null,
		texternal: [87,87,87,14,75,65,78,90,65,75,73,14,67,79,77,15, 87,79,82,75,83,15,18,16,16,25,15,80,85,66,15]
	},

	describer_map: null,
};
