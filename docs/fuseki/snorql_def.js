//snorql.js / snorql_ldb.js custom configuration
//based on Snorql for Japan Search by @masaka (https://www.kanzaki.com/)
var Snorqldef = {
	//@@overrides Snorql class variables
	vars: {
		relpath: "../img/",
		//the endpoint URI used by snorql. if not set, default ep is s/snorql/sparql/ of current.
		_endpoint: "http://localhost:3030/test/sparql",
		//URL to be set on #poweredby <a> element of HTML. Also used for home.uri unless explicitly specified
		_poweredByLink: "http://localhost:3030/",
		//anchor text for the above element. Also used for home.label unless explicitly specified
		_poweredByLabel: "Fuseki Test",

		//default query to be set on text area when loaded without user query
		default_query: "SELECT * WHERE {\n\t?s ?p ?o\n}\nLIMIT 100",

		//prefixes to display properties as QName (in addition to basic snorql._namespace)
		more_ns: {
			"dc": "http://purl.org/dc/elements/1.1/",
			"dct": "http://purl.org/dc/terms/",
			"foaf": "http://xmlns.com/foaf/0.1/",
			"skosxl": "http://www.w3.org/2008/05/skos-xl#",
			"cc": "http://creativecommons.org/ns#",
			"org": "http://www.w3.org/ns/org#",
			"dbp-ont": "http://dbpedia.org/ontology/",
			"geonames": "http://www.geonames.org/ontology#",
			"wgs84": "http://www.w3.org/2003/01/geo/wgs84_pos#"
		}
	},

	//@@home setting properties (copied to snorql.homedef in snorql.init_homedef).
	home: {
		//the type of SPARQL endpoint
		endpoint_type: "fuseki", // virtuoso|fuseki|any

		//base uri for resources in the endpoint
		//uri: "http://localhost:3030/",

		//replace Snorql submit button label
		submit_selector: "#qsection input[type=button]",
		submit_label: ["クエリ実行", "Run Query"],

		//toggle SPARQL Query section
		qsection_toggle: null,
		qsection_h2: null,
		use_own_h1: false,
	},

	//@@select query results table options
	sqr: {
		rows_option: [10, 20, 50, 100, "any"],
	},

	//@@snorql_ldb configuration
	ldb: {
		//try to fetch labels even if not is_home_uri
		fetch_label: true,

		//special treatment properties
		label_prop: "rdfs:label",
		img_prop: "schema:associatedMedia",
		thumb_prop: "schema:image",
		geo: {
			prop: "schema:geo",
			locprop: "schema:location"
		},
		//preferred order of properties for described item
		proporder: {
			showup: [
				"schema:endDate",
				"schema:startDate",
				"schema:longitude",
				"schema:latitude",
				"schema:geo",
				"rdf:value",
				"schema:datePublished",
				"schema:dateCreated",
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
		//property based class attribute for tbody element
		propclass: {
			"rdf:type" : "type",
			"schema:publisher" : "agential",
			"schema:contributor" : "agential",
			"schema:creator" : "agential",
			"schema:datePublished" : "temporal",
			"schema:dateCreated" : "temporal",
			"schema:temporal" : "temporal",
			"schema:spatial" : "spatial"
		},
		//properties that set direct link rather than describe link
		dlink_props: [
			"schema:url",
			"schema:relatedLink",
			"schema:image",
			"schema:associatedMedia",
			"schema:thumbnail",
			"schema:sameAs",
			"rdfs:seeAlso"
		],
		//properties that add type info for its value resource
		type_info_props: [
			"schema:url",
			"schema:associatedMedia"
		],

		//suffix mapping for external links
		link_sfx: [{ns: "http://geohash.org/", sfx: "?format=osm"}],
		//default open rows for multiple values
		showrows: 6,

		//@@ maps / IIIF related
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
		//NDC classification lookup - set null if not needed
		ndcld: null,
		texternal: [87,87,87,14,75,65,78,90,65,75,73,14,67,79,77,15, 87,79,82,75,83,15,18,16,16,25,15,80,85,66,15]
	},

	//specify {endpoint: new RegExp(uri_pattern)} to link certain uris to different endpoint
	describer_map: null,
};
