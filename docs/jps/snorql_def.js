//snorql.js / snorql_ldb.js custom configuration
//Japan Search (Virtuoso) endpoint
var Snorqldef = {
	//@@overrides Snorql class variables
	vars: {
		relpath: "../img/",
		_endpoint: "https://jpsearch.go.jp/rdf/sparql/",
		_poweredByLink: "https://jpsearch.go.jp/",
		_poweredByLabel: "Japan Search",

		default_query: "SELECT * WHERE {\n\t?s ?p ?o\n}\nLIMIT 100",

		more_ns: {
			"dc": "http://purl.org/dc/elements/1.1/",
			"dct": "http://purl.org/dc/terms/",
			"foaf": "http://xmlns.com/foaf/0.1/",
			"skosxl": "http://www.w3.org/2008/05/skos-xl#",
			"cc": "http://creativecommons.org/ns#",
			"org": "http://www.w3.org/ns/org#",
			"wgs84": "http://www.w3.org/2003/01/geo/wgs84_pos#",
			"jps": "https://jpsearch.go.jp/term/property/",
			"chname": "https://jpsearch.go.jp/entity/chname/",
			"place": "https://jpsearch.go.jp/entity/place/",
			"time": "https://jpsearch.go.jp/entity/time/"
		}
	},

	home: {
		endpoint_type: "virtuoso",
		is_virtuoso: "default",
		describe_as_construct: true,	// JPS Virtuoso errors on DESCRIBE; use CONSTRUCT instead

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
		img_prop: "schema:image",
		thumb_prop: "schema:thumbnail",
		geo: {
			prop: "jps:spatial",
			locprop: "jps:region",
			valprop: "jps:value"
		},
		proporder: {
			showup: [
				"jps:value",
				"jps:region",
				"jps:spatial",
				"schema:endDate",
				"schema:startDate",
				"jps:agential",
				"jps:temporal",
				"schema:temporal",
				"schema:spatial",
				"schema:provider",
				"schema:publisher",
				"schema:contributor",
				"schema:creator",
				"schema:alternateName",
				"schema:name",
				"dct:title",
				"rdfs:label",
				"schema:additionalType",
				"rdf:type"
			],
			showdown: []
		},
		propclass: {
			"rdf:type" : "type",
			"schema:publisher" : "agential",
			"schema:contributor" : "agential",
			"schema:creator" : "agential",
			"jps:agential" : "agential",
			"schema:datePublished" : "temporal",
			"schema:dateCreated" : "temporal",
			"schema:temporal" : "temporal",
			"jps:temporal" : "temporal",
			"schema:spatial" : "spatial",
			"jps:spatial" : "spatial"
		},
		dlink_props: [
			"schema:url",
			"schema:relatedLink",
			"schema:image",
			"schema:associatedMedia",
			"schema:thumbnail",
			"schema:sameAs",
			"rdfs:seeAlso"
		],
		type_info_props: [
			"schema:url",
			"schema:associatedMedia"
		],
		link_sfx: [],
		showrows: 6,

		use_iiif_viewer: true,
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
