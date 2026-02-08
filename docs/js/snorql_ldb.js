//Snorql plugin
"use strict";
var _sldb_version = "v2.39";
var Snorqldef, SPARQL, L, CMEditor;
//@@ DESCRIBE query result handler (accessible as snorql.jrdf) /////////////////////////////////////////

/** JavaScript port plus of Linked Data Browser (masaka)
 * extention of Snorql.displayRDFResult (displays DESCRIBE/CONSTRUCT results)
 * created 2018-12-08
 * modified 2024-11-15
 * @param {Object} snorql	calling object, i.e. instance of Snorql class
 * @param {String} target_uri	URI of the described resource (value of describe)
 * @param {String|Boolean} is_home_uri	flag to indicate the uri to describe is a resource in this triple store
 */
var JsonRDFFormatter = function(snql, target_uri, is_home_uri){
	/// short cut for snorql globals
	this.snql = snql;
	this.ns = snql._namespaces;
	this.endpoint = snql._endpoint;
	this.sq_formatter = new SPARQLResultFormatter(null, this.ns, snql, this);	//reuse _formatNode. ★added param this 2024-10-26
	
	/// basic global vars are generally defined based on snorql. Snorqldef will be reflected later in initdef()
	this.uris ={
		tgrsrc: target_uri || "",	//target resource URI for SPARQL describe
		primary: target_uri || "",	//primary uri to process in this.format. usually same as tgrsrc. see the case askex ndla
		img: [],	//could be multiple
		thumb: null,
		home: null,	//later will be dedined in initdef()
		proced: [],	//URIs already processed to format a table
		current: null	//to assign at format_one_uri for later table processing 2024-10-26
	};
	this.is_home_uri = is_home_uri;	//whether the target is home resource's uri of this endpoint
	this.has_target_resource = undefined;	//make sure result has target URI resource
	
	/// basic global vars (value holders)
	this.rdfjson = null;	//RDF/JSON (Talis) = object {uri1 : {p1: [o1, o2...], p2: ...}, uri2: ...}
	this.title = null;
	this.thmub_tb = null,	//tbody that contains thumbnail info
	this.rdftype = "";	//local name of rdf:type of the base object
	this.rdftype_more = "";	//2nd rdf:type, e.g. Person in case of Agent 2021-01-18
	this.current_type = "";	//local name of rdf:type of the current object (diffrent from rdftype in addex table)
	this.category = "";	//local name of schema:category of the current object, if any
	this.saved = {rdfjson:[]};	//hold anything that could be referred later
	this.ovtds = {};	//key=object URI, value=td nodes of the URI (to add a label etc. async) 2020-08-25
	this.proptds = {};	//key=property URI, value=td nodes of the property (to add a label etc. async) 2021-02-27
	this.media_types = {};	//register rdf:type of schema:url and schema:associatedMedia
	this.num_label_cand = 0;	//counter of non-literal resources. used to decide whether fetch ext labels
	//this.rev_rdfjson = null;	//for incoming properties 2021-10-20 --> moved to RDFFormatterTools
	
	/// some predefined values
	this.exserv = null;
	this.relpath = snql.relpath;	//"" if not set in Snorqldef
	this.langidx = Util.langidx,	//,Util.ualang === "ja" ? 0 : 1;
	this.dlink_props = [];	//props to treat value as direct link
	this.xplabeluri = "urn:x-proplabels",	//extra label property uri (pseudo uri for construct) 2020-06-25
	this.xplabels = null;	//holds xplabeluri resources if later query returns values for the uri
	this.ndcld = {};	//test 2022-10-11
	this.ttl_msearch = null;	//whether to add title_more_search. if null, depend on rdftype. set false to skip always
	
	//additional init based on Snorqldef
	this.initdef.set_base(this, snql.homedef);
	this.current_graph = this.initdef.set_current_graph(snql.homedef, this.uris.tgrsrc);
}
/**
 * initializer based on Snorqldef (snorql_def.js)
 */
JsonRDFFormatter.prototype.initdef = {
	snql: null,
	/**
	 * setup basic configuration 
	 * @param {Object} that	JsonRDFFormatter itself to add more properties
	 * @param {Object} homedef	contains all Snorqldef.home plus some props for snorql. {} if not provided.
	 */
	set_base: function(that, homedef){
		//Snorqldef from snorql_def. Some of them can be overriden by Snorqldef._inc
		var snqdef;
		if(Snorqldef){
			//in this section,  Snorqldef._inc.ldb, .askex, ._root will be merged. _inc.home, .vars are proc'd in snorql: this mechanism is provided here for programatical switching of Snorqldef
			if(Snorqldef._inc) Util.snq_extender(Snorqldef, Snorqldef._inc, ["ldb", "askex"], "_root");
			snqdef = Snorqldef
		} else snqdef = {};
		
		//homedef
		that.is_virtuoso = homedef.is_virtuoso;	//2021-02-09 for later_table. set to "default" to get incoming triples (not CBD)
		//that.jps_compatible removed
		that.img = homedef.img;
		that.uris.home =  homedef.uri;	//base uri of resources in the endpoint. set to _poweredByLink at snorql.init() if not provided
		this.snql = that.snql;	//required in setup_geo and set_uri
		

		that.pdesc = snqdef.prop_description || {};	//description of some (app specific) properties for tool tips, if any
		that.pdlabel = snqdef.prop_desc_label || {};	//descriptive labels of some (app specific) properties, if any. Used to show label before orignal property QName, see AddExtraInfo.prop_desc_label 2024-08-17

		//ldb specific
		var ldbdef = snqdef.ldb;
		that.ldbdef = ldbdef || {};	//different from Snorqldef.ldb, that.ldbdef can use test e.g. if(that.ldbdef.aproperty)
		if(ldbdef){
			//if ldb, provide values for those predef props
			this.setup_ldb_specific(ldbdef, that);
		}else{
			//otherwise, leave them undefined
			this.setup_nonldb_generic(that);
		}
		
		//for NDC (nippon dicimal classification) display
		that.ndc = {prop: that.ns.schema + "about"};
		for(var i=0; i<10; i++) that.ndc[i] = [];
		/// some functions / reg exp
		that.objv_sort = function(a, b){return (a.value < b.value) ? -1 : 1; }; //sort by object value
		that.description_sort = ldbdef ? this.define_descr_sort() : that.objv_sort;
		if(that.link_sfx) that.link_sfx.forEach(function(def){
			def.len = def.ns.length;
		});
		that.relmatch_pat = new RegExp("^" + that.ns.skos + "(exact|close|related)Match$");	//@@expects skos ns def
		set_subdet_props(snqdef.simpler);
		//instantiate associated classes
		that.tools = new RDFFormatterTools(that);
		that.qh = new GnrQueryHandler(that);
		that.addex = new AddExtraInfo(that);
		that.askex = new AskExternal(that, snqdef.askex);
		that.on_prop.init(that);
		that.json.init(that);
		//to avoid external fetch for search engine bot. 2021-09-24
		if((that.is_bot = navigator.userAgent.match(/(bot|crawler|spider)\b/) ? true : false)){
			that.exlabel.fetch = false;
		}
		//uris that does not treat as direct link even if it is a value of dlink_props
		var non_dlink_uris = Object.keys(that.askex.pat2proc);
		if(homedef.desc_uripats) non_dlink_uris = non_dlink_uris.concat(homedef.desc_uripats);
		that.non_dlink_pat = new RegExp("^(" + non_dlink_uris.join("|") + ")");
		//2023-02-01 experimental
		that.anylabels = snqdef.anylabels || null;
		
		//if Snorqldef._inc presents, each prop val of Snorqldef will be replaced by that of _inc
		function extender(_inc, Snorqldef, homedef){
			for(var key in _inc){
				//basic 3 properties have nested prop defs, so examine only defined in _inc
				if(["vars", "ldb", "askex"].includes(key)) extend_each(_inc[key], Snorqldef[key]);
				//home is already processed in snorql to be homedef, destination should be homedef
				else if(key === "home") extend_each(_inc[key], homedef);
				//other properties are replaced entirely
				else Snorqldef[key] = _inc[key];
			}
			return Snorqldef;
		}
		//for ["vars", "ldb", "askex"] examine nested properties
		function extend_each(from, to){
			for(var prop in from) to[prop] = from[prop];
		}
		//simpleモードで隠すプロパティの設定2024-10-31
		function set_subdet_props(sdef){
			if(sdef){
				//format_one_propのtest_subdetで表示、非表示のクラスをセットする
				that.det_props = sdef.det_props || [];	//properties to give "det" class
				that.subdet_props = sdef.subdet_props || [];	//properties to give "det" class if subtable
				that.sub_swap_props = that.sub_swap_rev = {};
				var swaps = sdef.sub_swap_props;
				if(swaps){
					Object.keys(swaps).forEach(function(p){
						//入れ子テーブルでの設定のためにpoリストを確認するが、そのキーはqnameではなくURIなので展開しておく
						//swapsが{"schema:name": "rdfs:label"}のとき
						//sub_swap_props[schema:name] = http://www.w3.org/2000/01/rdf-schema#label
						that.sub_swap_props[p] = that.initdef.set_uri(swaps[p]);
						//sub_swap_rev[rdfs:label] = http://schema.org/name
						that.sub_swap_rev[swaps[p]] = that.initdef.set_uri(p);
					});
				}
			}else{
				that.det_props = that.subdet_props = [];
				that.sub_swap_props = that.sub_swap_rev = {};
			}
		}
	},
	//generic (i.e. no snorql_def ldb section) setting for ldb related
	setup_nonldb_generic: function(that){
		that.props = {dist:{}, typeinfo:[]};
		that.geo = {prop: {}, strctprop: {}, valprop: {}, wgsprop: {}};
		that.link_sfx = null;
		that.propclass = {};
		that.acsinfo = {};
		that.showrows = 4;
		that.exlabel = {
			"fetch_label": that.is_home_uri === true,
			"lang_filter": "",
			"union": function(){return ""},
			"more_cond": function(){return ""},
			"vars": "?s ?o ?en",
			"optional": "",
			"set_label": function(bind){return (Util.ualang !== "ja" && bind.en) ? bind.en.value : bind.o.value;},
			"pfxdecl": "",
		};
		//if(!Snorqldef) Snorql = {ldb: null};
	},
	/**
	 * assign predifined values for ldb when specific graph in mind
	 * @param {Object} ldbdef	object defined in Snorqldef.ldb
	 * @param {Object} that	calling JsonRDFFormatter instance
	 */
	setup_ldb_specific: function(ldbdef, that){
		var langfilter = "OPTIONAL {?s <" + that.ns.schema + "name> ?en . FILTER(lang(?en)=\"en\")}";	//use schema:name label@en for other lang if available	
		//RDF properties
		that.props = this.setup_rdfprops(ldbdef, that);
		//geo related properties
		that.geo = this.setup_geo(ldbdef);
		//access info holder
		that.acsinfo = {
			pprop: "",
			prvprop: this.set_uri("schema:provider"),
			provider: []
		};
		that.exserv = ldbdef.texternal ? Util.str.rset(ldbdef.texternal, 32) : null;
		var iiifv = ldbdef.use_iiif_viewer;
		if(iiifv){
			that.use_iiif_viewer = true;
			Util.iiif.viewer = (typeof(iiifv)==="string" ? iiifv : Util.iiif.default_viewer) +
			"?" + (ldbdef.iiif_manifest_param || "manifest") + "=";
		}
		that.link_sfx = ldbdef.link_sfx;	//suffix mapping for external links
		//propety based class attribute
		that.propclass = ldbdef.propclass || {};
		//preferred order of properties. ★if no proporder presents, property will be listed by the order of URI sort
		if(ldbdef.proporder){
			//allow natural order (from to to bottom) showup_rev for easy def of showup 2024-09-04
			if(ldbdef.proporder.showup_rev) ldbdef.proporder.showup = ldbdef.proporder.showup_rev.reverse();
			var actions = {showup: "unshift", showdown: "push"};
			that.proporder = {};
			for(var type in actions){
				that.proporder[actions[type]] = [];
				var def = ldbdef.proporder[type];
				if(def) def.forEach(function(map){
					that.proporder[actions[type]].push(this.set_uri(map));
				}, this);
				else console.warn("missing '" + type + "' in ldb.proporder", ldbdef.proporder);
			}
		}
		that.showrows = ldbdef.showrows || 4;
		//test 2022-10-11/14
		if(ldbdef.ndcld) that.ndcld = ldbdef.ndcld;
		//whether to fetch rdfs:label by addex.labels(). if set to "+prop", then also fetch property labels
		that.exlabel = {
			"fetch": that.is_home_uri === true ? ldbdef.fetch_label : false,
			"lang_filter": langfilter,
			"union" : ldbdef.label_union || function(){return "UNION {?uri ?p [?q ?s]}";},
			"more_cond": ldbdef.label_more_cond || function(){return ""},
			"vars": ldbdef.label_vars || "?s ?o ?en",
			//AddExtraInfo.labelsで言語フィルターの代わりに追加クエリを記述できる
			"optional": ldbdef.label_optional || ldbdef.label_lang_filter || langfilter,
			//クエリ結果からラベルを組み立てる。optionalでrdfs:label以外の情報を取得して組み合わせるなど（例YMA）2024-04-15
			"set_label": ldbdef.set_label || function(bind){return (Util.ualang !== "ja" && bind.en) ? bind.en.value : bind.o.value;},
			"pfxdecl": ldbdef.label_pfxdecl || "",
		};
		//set ldb.ttl_msearch to false to disable title_more_search 2024-10-20
		if(typeof ldbdef.ttl_msearch !== "undefined") that.ttl_msearch = ldbdef.ttl_msearch;
	},
	/**
	 * RDF propety based definitions
	 * @param {Object} ldbdef	object defined in Snorqldef.ldb
	 * @param {Object} that	calling JsonRDFFormatter instance
	 * @return {Object}	definition object
	 */
	setup_rdfprops: function(ldbdef, that){
		var props ={
			"label": this.set_uri(ldbdef.label_prop),	//that.ns.rdfs + "label";
			"img": this.set_uri(ldbdef.img_prop),
			"thumb": this.set_uri(ldbdef.thumb_prop),
			"dist": {},	//describe in sub table
			"typeinfo": []	//add type info to the value resource
		};
		//setup "describe in sub table" properties defined in snorql_def
		if(ldbdef.dist_props) for(var prop in ldbdef.dist_props){
			props.dist[this.set_uri(prop)] = new RegExp(ldbdef.dist_props[prop].replace("%home%", that.uris.home));
		}
		//properties whose values will be treated as direct external links, rather than describe=value
		if(ldbdef.dlink_props) ldbdef.dlink_props.forEach(function(pdef){
			that.dlink_props.push(this.set_uri(pdef));
		}, this);
		//additional dlink props set by user
		if(ldbdef.more_dlink_props) ldbdef.more_dlink_props.forEach(function(pdef){
			that.dlink_props.push(this.set_uri(pdef));
		}, this);
		//setup "add type info" properties defined in snorql_def
		if(ldbdef.type_info_props) ldbdef.type_info_props.forEach(function(pdef){
			if(pdef instanceof Array) props.typeinfo.push(this.set_uri(pdef[0]) + ";" + this.set_uri(pdef[1]));
			else props.typeinfo.push(this.set_uri(pdef));
		}, this);
		
		return props;
	},
	/**
	 * setup geo related properties
	 * RDF propety based definitions
	 * @param {Object} ldbdef	object defined in Snorqldef.ldb
	 * @return {Object}	definition object
	 */
	setup_geo: function(ldbdef){
		var geo = {
			prop: {
				geo: this.set_uri(ldbdef.geo.prop),	//schema:geo
				strct: this.set_uri(ldbdef.geo.strctprop),
				region : this.set_uri(ldbdef.geo.regionprop),
				val : this.set_uri(ldbdef.geo.valprop),
				loc: this.set_uri(ldbdef.geo.locprop),	//schema:location
				lat: this.set_uri("schema:latitude"),
				long: this.set_uri("schema:longitude"),
				cover: this.set_uri("schema:geoCoveredBy"),
				within: "",
				alt: this.set_uri("schema:geoMidpoint")	//2024-11-25
			},
			cover_obj: {},
			procd_subj: [],
			candcount: 0,
			cand_subj: [],
			cand: {
				ap: [], //access provider
				cs: [],	//content/creator specific
				es: [],	//entity (GLAM) specific
				pr: [], //publication with region
				cj: [],	//content/creator simply Japan (or America)
				gl: [] //generic location
			},
			candreg: {},	//register each cand with its subject as key
			pseudop: {lat: "lat of coveredBy", long: "long of coveredBy"}, //{lat: "(latitude)", long: "(longitude)"},
			wgsprop: {}
		};
		if(this.snql.more_ns.wgs84) geo.wgsprop = {
			lat: this.snql.more_ns.wgs84 + "lat",
			long: this.snql.more_ns.wgs84 + "long",
		};
		return geo;
	},
	/**
	 * determine current graph name 2023-11-15
	 * @param {Object} homedef	all Snorqldef.home plus some props for snorql
	 * @param {String} tguri	URI of the described resource (value of describe)
	 * @return {String|null}	current graph name or null
	 */
	set_current_graph: function(homedef, tguri){
		var graph_pat, pos, pfx, m;
		if(homedef && homedef.graph && homedef.datauri_pat){
			graph_pat = homedef.datauri_pat + homedef.graph.pat_sfx;
			pos = homedef.graph.num_dpat_par + 1;
			pfx = homedef.graph.pfx;
		}else{
			graph_pat = "[#/]([^#/\-]+)[#/]+$";
			pos = 1;
			pfx = "";
		}
		if((m = tguri.match(new RegExp(graph_pat)))) return pfx + m[pos];
		else return null;
	},
	////// utilities
	//descriptionソートのための正規表現。unicode非対応ブラウザも
	define_descr_sort: function(){
		var dsort_re = RegExp.prototype.hasOwnProperty("unicode") ? 
			new RegExp("\\p{sc=Kana}", "u") : new RegExp("^(アクセス|サービス)");
		//descriptionの場合、カタカナ導入句を後ろに
		return function (a, b){
			if(a.value.match(dsort_re)){
				if(b.value.match(dsort_re)) return (a.value < b.value) ? -1 : 1; else return 1;
			}else if(b.value.match(dsort_re)) return -1;
			else return (a.value < b.value) ? -1 : 1;
		};
	},
	//constructs a uri from [nspfx, localname] array
	set_uri: function(qname){
		if(!qname) return "";
		var nslocal = qname.split(":");
		return (this.snql._namespaces[nslocal[0]] || this.snql.more_ns[nslocal[0]] || "") + nslocal[1];
	}
};

//////functions of JsonRDFFormatter
////@@ basic processes
/** display DESCRIBE/ CONSTRUCT results (JSON), called from snorql
 * @param {Object} json	SPARQL results in JSON format
 * @param {String} heading	heading in the result display section
 * @param {String} qtype	query type
 */
JsonRDFFormatter.prototype.display_result = function(json, heading, qtype){
	var that = this,
	div =document.getElementById("result");	//use #result itself, not append a new child div
	//error handling
	if(!json){
		return json_error_message(div, 0, "p");
	}else if(json.status && json.status === "error"){
		return json_error_message(div, 1, "pre");
	}else if(json.head && json.head.status === "error"){
		return json_error_message(div, 2, "pre");
	}
	//prepare heading
	this.qtype = qtype;
	var that = this,
	h2 = Util.dom.element("h2");
	h2.appendChild(Util.dom.text(heading));
	document.body.classList.add("describe");	//2024-08-31
	this.snql._display(h2, "result");	//not append, but replace a message <p> with h2
	if(qtype === "DESCRIBE") this.addex.test_external_link(h2);
	if(json.results && json.results.bindings.length === 0) return no_res_message(div, qtype);
	this.div_descr = div;
	//the main process
	var subdiv = this.proc_json(json, div);
	this.addex.prop_desc_label(document);	//test 2024-08-17
	if(document.body.getAttribute("data-type")==="prepare") document.body.removeAttribute("data-type");	//2024-07-20
	//more info
	Util.title.set(this, qtype, h2);
	//changed to call labels asynchronously 2020-08-25
	if(this.exlabel.fetch){
		//fetch labels iif non literal values present
		if(this.num_label_cand){
			this.addex.labels(this.uris.tgrsrc);
			if(this.anylabels) this.anylabels.forEach(function(def){
				this.addex.get_any_labels(this.ovtds, def.uripat, def.qpat, def.ns, def.tdclass);
			}, this);
		}
		//fetch labels of prop names if desired, eg NCR. 2021-02-27
		if(this.exlabel.fetch === "+prop") this.addex.prop_labels();
	}
	Util.check_hilite();
	
	function json_error_message(div, status, elt){
		that.snql.__msg(div, that.snql.set_message(status, json), "p");
		var busy = div.querySelector(".busy");
		if(busy) div.removeChild(busy);
		return false;
	}
	function no_res_message(div, qtype){
		//resource not in RDF store is not a fail
		//display h2 (w/ link to URI) and try to find if it is object(s) of any other resource
		that.snql.__msg(div, "[no result for " + qtype + " query]", "p");
		if(qtype === "DESCRIBE"){
			that.askex.proc(div);
			var msgarea = Util.dom.element("p");
			div.appendChild(msgarea);
			that.addex.osp(div, msgarea);
		}
		document.body.classList.remove("prepare", "describe"); //2024-11-18
		Util.title.h2_done = true;	//prevent Util.title.tselect from overriding description heading 2024-12-01
		return false;
	}
	//moved function proc_json and find_best_geo to independent method proc_json
};
/**
 * processes the results set json
 * @param {Object} json	SPARQL results in JSON format
 * @param {DOMNode} div	element node that has the description table
 * @return {DOMNode}	sub div element node that directly has the description table
 */
JsonRDFFormatter.prototype.proc_json = function(json, div){
	this.rdfjson = json.results ? this.json.toRDFJson(json) : json;
	var subdiv = this.format();
	div.appendChild(subdiv);
	if(this.geo.candcount){
		//to fetch geo. See one_object() in format_one_prop for direct geo properties
		var that = this, cand = this.on_prop.find_best_geo();
		//if(cand) cand.otd.appendChild(that.addex.geo_table(cand.val, cand.lprop, true, cand.subj));
		if(cand) this.addex.geo_table(cand.otd, cand.val, cand.lprop, true);	//, cand.subj
		this.geo.candcount--;
	};
	if(this.addex.primimg_plus(div)) div.classList.add("with_pimg");
	else if(this.rdftype === "和歌" || this.category === "和歌") Util.waka.show(this, div, "和歌");
	else if(this.category === "俳句") Util.waka.show(this, div, "俳句");
	//title search for item (excluding dictionary entities) 2020-03-28
	if(this.ttl_msearch) this.addex.title_more_search(this.rdftype);
	this.postscript(div);
	/*
	if(this.is_home_uri){
		//add dataset table for MLA per Wikidata new property proposal discussion 2023-11-30
		if(this.rdftype === "Agent") this.addex.as_access_provider(div, this.uris.tgrsrc);
	}else{
		//get description from external URI 2020-04-04, 2020-04-19
		this.askex.proc(div);
	}
	*/
	//2019-02-11
	this.addex.set_osp_btn(div);
	return subdiv;

	//function find_best_geo moved to this.find_best_geo
};
//proc() is replaced by (merged to) proc_json
//toRDFJson and binds2rdf moved to JSON format conversion section

/**
 * generates description table from RDF/JSON
 * @param {DOMNode} div	element node that has the description table
 * @return {DOMNode}	div element node that has the description table
 */
JsonRDFFormatter.prototype.format = function(div){
	if(!div) div = Util.dom.element("div");
	//var div = Util.dom.element("div");
	var uris = Object.keys(this.rdfjson);	//order of uris is not the same as keys in this.rdfjson
	if(this.uris.tgrsrc) uris = this.tools.confirm_tgsrc(uris);
	//xplabeluri is special uri to represent prop labels and to be constructed by query e.g. ask_wikidata
	if(this.rdfjson[this.xplabeluri]) this.xplabels = this.rdfjson[this.xplabeluri];	//2020-06-25
	uris.forEach(function(uri){
		if(uri === this.xplabeluri) return;	//xplabeluri resources are handled at proc_one_object()
		if(this.uris.proced.indexOf(uri) !== -1) return;	//avoid outside table wikidata link 2020-09-13
		var tbl = this.format_one_uri(uri);
		if(tbl) div.appendChild(tbl);
	}, this);
	//RDF json might have incoming properties (possible when called from AskExternal)
	this.tools.proc_rev_table(div);
	return div;
	
};

////@@ handles one subject URI
/**
 * format a table for one URI
 * @param {String} uri	subject URI of the resource to process
 * @param {String} pprop	parent property URI of the current resource (undefined if top level)
 * @param {String} ppqname	QName of the parent property (undefined if top level)
 * @param {DOMNode} table	table element to setup prop-vals for this uri. only provided from add_later_table
 * @param {Integer} nest	provided from addex.later_table
 * @return {DOMNode}	table element node that describes one resource
 */
JsonRDFFormatter.prototype.format_one_uri = function(uri, pprop, ppqname, table, nest=0){
	//console.log(uri, pprop, table);
	if(this.uris.proced.indexOf(uri) !== -1){
		//uri already processed
		return this.sq_formatter._formatURI({value: uri, type: "uri"}, "o", 2);
	}else if(uri !== this.uris.tgrsrc && !pprop && this.is_home_uri !== true && this.qtype !== "CONSTRUCT"){
		//if uri is not the target in the top level and not home_uri, check for incoming properties 2021-10-20
		//console.log(this.has_target_resource, this.is_home_uri);
		if(!this.uris.primary || uri !== this.uris.primary){
			//uris.primary is eg ndla when tgrsrc is ndl/entity 2021-11-11
			this.tools.test_reverse(uri, this.rdfjson[uri], true);
			return null;
		}
	}
	this.uris.current = uri;
	var po = this.rdfjson[uri];	//property:object of this URI
	if(!po) return null;	//in case reques uri has extension and rdf not
	if(!table){
		table = Util.dom.element("table");
		this.tools.set_table_caption(table, uri, pprop);
		this.uris.proced.push(uri);	//avoid re-format for nested URI
	}
	table = Util.dom.prepare_desc_table(table);
	//parent objects
	var pa = {
		"prop": pprop,
		"table": table,
		"pdescr": pprop ? (this.pdesc[ppqname + "_g"] || {}) : this.pdesc,
		"nest": nest
	},
	ttype = "";	//rdftype of the item described in this table
	var geopo, coverpo;
	if((coverpo = po[this.geo.prop.cover]) && (geopo = po[this.geo.prop.geo])){
		//coverprop should be evalueted here because geo and nested props will be processed first in forEach
		this.geo.cover_obj[geopo[0].value] = coverpo;
	}
	//for each property of subject URI
	this.tools.order_props(po, this.proporder).forEach(function(p){
		if(p === this.ns.rdf + "rest") return;
		else if(p === this.ns.rdf + "first") table.appendChild(this.tools.proc_rdf_list(po));
		else{
			var tbody = this.format_one_prop(po, {"prop": p, "subj": uri}, pa);
			table.appendChild(tbody);
			if(!ttype) ttype = tbody.getAttribute("data-type") || ""; //null;
		}
	}, this);
	add_microdata(this);
	return table;
	
	//test to add microdata
	function add_microdata(that){
		//find appropriate itemtype for microdata
		var itemid, schematype;
		if(pprop){
			//disabled in favor of flat microdata structure
			schematype = ttype.match(/^[A-Z]/) ? ttype : "";
		}else{
			itemid = uri;
			schematype = that.current_type.match(/^[A-Z]/) ? that.current_type : "CreativeWork";
			table.setAttribute("itemid", itemid);
		}
		if(schematype){
			table.setAttribute("itemscope", "");
			table.setAttribute("itemtype", "http://schema.org/" + schematype);
			if(schematype === "Place") table.setAttribute("itemprop", "location");
		}
	}
};

////@@ hendles one propety of a subject URI
/**
 * process one property (multiple object values)
 * @param {Object} po	property-object set of current resource
 * @param {Object} sp	{subj: subject URI of this property, prop: property to process}
 * @param {Object} pa	parent objects {prop: parent property URI of the current resource (null if top level), 
 	table: ancestor table to append result tbody (to check has_map etc.)}
 * @return {DOMNode}	tbody element node that group up description of this property
 */
JsonRDFFormatter.prototype.format_one_prop = function(po, sp, pa){
	if(!po[sp.prop]) console.log(sp.subj, sp.prop, po);
	//RDF objects array of this property-object set
	var that = this,
	objs = po[sp.prop].sort((sp.prop === this.ns.schema + "description") ? this.description_sort : this.objv_sort),
	tbody = Util.dom.element("tbody"),
	params = {
		numobj: objs.length,	//object count of this array
		pclass: null,	//HTML class attr for this property
		pqname: this.sq_formatter._toQName(sp.prop),	//QName of the property
		pprop: pa.prop,	//parent property
		"nest": pa.nest
	};
	//HTML tbody element to group up rows for this property
	//hilite agential, temporal, spatial
	if((params.pclass = this.propclass[params.pqname])){
		tbody.className = params.pclass + " ats";	//agential, temporal, spatial
		if(params.pclass === "type"){
			find_rdftype(objs[0].value);
			//test to add microdata
			if(pa.prop) tbody.setAttribute("data-type", this.current_type);	//rdftype
			document.body.setAttribute("data-type", this.current_type);	//rdftype
		}else if(params.pclass === "additionalType"){
			find_rdftype(objs[0].value, true);
		}
	}else if(sp.prop === this.props.label){
		if(!this.title) this.title = objs[0].value;
		else if(pa.table.parentNode){
			var pst = pa.table.parentNode.querySelector("span.subtext");
			if(pst) pst.innerText = " (" + objs[0].value + ")";
		}
		tbody.className = "label";
	}else if(sp.prop === this.props.img){
		//register all images
		objs.forEach(function(o){this.uris.img.push(o.value);}, this);
	}else if(sp.prop === this.props.thumb){
		//use only the first thumbnail if multiple present
		this.uris.thumb = objs[0].value;
		this.thmub_tb = tbody;
		tbody.className = "thumb";
	}else if(sp.prop === this.geo.prop.cover || sp.prop === this.geo.prop.within){
		//this.geo.covering_obj = objs;
		this.geo.cover_obj[sp.subj] = objs;
	}
	test_subdet(tbody, params.pqname);
	if(sp.subj === objs[0].value && this.uris.proced.indexOf(sp.subj) !== -1){
		//loop error in nested uri (which was already formatted)
		console.warn("same subj, obj", sp.subj, "for", sp.prop);
		return tbody;
	}
	pa.ancestor_table = pa.table.parentNode ? pa.table.parentNode.closest("table") : null;
	//processes each object of this property
	objs.forEach(function(myobj, i){
		sp.obj = myobj;	//add obj to sp so that proc_one_object can use it as spo
		var ovtd = this.proc_one_object(i, po, sp, pa, tbody, params);
	}, this);
	if(tbody.toggler) tbody.toggler.click();
	return tbody;
	
	//objectのvalueを用いて並べ替える
	function obj_value_sort(a, b){
		return (a.value < b.value) ? -1 : 1;
	}
	//descriptionの場合、カタカナ導入句を後ろに
	function description_sort(a, b){
		if(a.value.match(that.dsort_re)){
			if(b.value.match(that.dsort_re)) return (a.value < b.value) ? -1 : 1; else return 1;
		}else if(b.value.match(that.dsort_re)) return -1;
		else return (a.value < b.value) ? -1 : 1;
	}
	function find_rdftype(val, additional){
		var type_name = Util.uri.split(val, true);
		if(!that.rdftype && !additional){
			that.rdftype = type_name;
			if(that.ttl_msearch === null && !type_name.match(/^\w/)) that.ttl_msearch = true;
		}else{
			that.rdftype_more = type_name;
		}
		that.current_type = type_name;	//2024-08-30
	}
	//simpleモードで隠すプロパティtbodyの設定2024-10-31
	function test_subdet(tbody, pqname){
		var swap;	//sub_swap_props、sub_swap_revでpqnameをキーに設定する対象プロパティのURI
		if(that.det_props.includes(pqname)){
			//simpleモードですべて隠すプロパティ
			tbody.classList.add("det");	//2024-10-19
			//入れ子テーブルで、sub_swap_propsの値プロパティ（rdfs:label）があるとき、キーのプロパティ（schema:name）は表示する
			if((swap = that.sub_swap_props[pqname]) && po[swap]) tbody.classList.add("subshow");
		}else if(
			//simpleモードの入れ子テーブルで隠すプロパティ、もしくは
			that.subdet_props.includes(pqname) ||
			//sub_swap_revの値プロパティ（schema:name）があるとき、キーのプロパティ（rdfs:label）は
			((swap = that.sub_swap_rev[pqname]) && po[swap])
		){
			//入れ子テーブルでは表示しない（rdfs:labelには.subdetが設定されるが、これは親テーブルでは影響しない）
			tbody.classList.add("subdet");
		}
	}
};

////@@ hendles one object value of a s-p
/**
 * process one object value. separated from format_one_prop 2020-05-27
 * @param {Integer} i	object position
 * @param {Object} po	property-object set of current resource
 * @param {Object} spo	{subj: subject URI of this property, prop: property to process, obj: current target object}
 * @param {Object} pa	parent objects {prop: parent property URI of the current resource (null if top level), 
 	table: ancestor table to append result tbody (to check has_map etc.),
 	ancestor_table: closest parent of pa.table or null}
 * @param {DOMNode}	tbody element node for current property
 * @param {Object} params	some values from format_one_prop
 */
JsonRDFFormatter.prototype.proc_one_object = function(i, po, spo, pa, tbody, params){
	var that = this,
	row = Util.dom.element("tr"),	//HTML tr element to include this one prop-obj pair
	optd = Util.dom.element("td"),	//object property td = HTML td element for property
	myoval = spo.obj.value,	//value of current one object
	is_nonliteral = spo.obj.type !== "literal";
	
	//property cell (td)
	if(i === 0) initial_propval();	//show property name
	else optd.className = "repeated";	//no show, but need for CSS :nth-child
	row.appendChild(optd);
	
	//value cell (td)
	var ovtd = Util.dom.element("td"),	//object value td = HTML td element for property value
	ovtd_val = this.set_object_tdval(spo.obj, spo.prop, spo.subj, params.pqname, params, tbody);
	if(ovtd_val && ovtd_val.parent_has_map){
		pa.table.has_map = true;	//signal from map not yet on DOM tree
	}else if(tbody.has_map){
		pa.table.parent_has_map = true;	//one more step further
	}
	if(!this.ovtds[myoval]) this.ovtds[myoval] = [];

	//add microdata 2020-02-13
	if(params.pqname) set_microdata_prop(ovtd);
	if(ovtd_val){
		if(params.extraval || tbody.has_map) ovtd.classList.add("extraval"); //入れ子テーブルを判定できるようにする。2024-11-15
		proc_otdval(ovtd, ovtd_val);
		row.appendChild(ovtd);
		tbody.appendChild(row);
	}
	//property test (mostly geo related, but also license description). note property is also tested in set_object_tdval()
	this.on_prop.proc(i, po, spo, pa, ovtd, myoval);
	//return ovtd;
	
	//////////// detailed proc functions. some variables are declared in main body of proc_one_object
	//when the first value of the property
	function initial_propval(){
		//property cell is generated only for the first value
		var pv = spo.prop.match(/^http/) ? that.sq_formatter._formatURI({"value": spo.prop}, "p", 1, false) :
			Util.dom.element("span", spo.prop),	//pseudo prop for coveredBy lat/long
		pdescr = pa.pdescr[params.pqname],
		pqname = params.pqname;
		pv.firstChild.addEventListener("click", function(ev){
			//Control + click is defined at snorql.js to show URI (prompt)
			if(ev.getModifierState("Shift")) location.href = "?describe=" + encodeURIComponent(this.getAttribute("title"));	//this is event specific. not JsonRDFFormatter
		});
		if(pqname) pv.setAttribute("data-plabel", pqname.substring(pqname.indexOf(":") + 1));
		optd.appendChild(pv);
		if(params.numobj > 1){
			optd.setAttribute("rowspan", params.numobj);
			//test to add row toggler 2019-04-28
			if(params.numobj > that.showrows + 1) tbody.toggler = that.tools.add_toggler(optd, params.numobj);
		}
		if(pdescr) optd.title = pdescr[that.langidx];
		if(that.xplabels && that.xplabels[spo.prop]){
			//add a label to propety: ask_wikidata() results for now 2020-06-25
			optd.appendChild(that.tools.set_wrapper_content(that.xplabels[spo.prop][0].value));
		}else{
			//test for property labels 2021-02-27
			if(!that.proptds[spo.prop]) that.proptds[spo.prop] = [];
			that.proptds[spo.prop].push(optd);
		}
		if(spo.subj === "reverse"){
			//incoming triple, set by test_reverse()
			optd.appendChild(Util.dom.element("span", " of", {
				"title": "The item is " + pv.innerText + " of the value",
				"class": "marked"
			}));
		}
	}
	
	//odtv could be an array, eg a geohash URI and a map table
	function proc_otdval(ovtd, ovtd_val){
		if(ovtd_val instanceof Array){
			if(is_nonliteral) that.ovtds[myoval].push(ovtd instanceof Array ? ovtd[0] : ovtd);	//exhib item returns non array
			ovtd_val.forEach(function(ov){
				//test for exhib image replacement of linked item 2022-09-23
				if(params.image && ov.tagName === "SPAN") ov.firstChild.href += "&img="+params.image;
				ovtd.appendChild(ov);
			});
		}else{
			if(is_nonliteral) that.ovtds[myoval].push(ovtd);
			ovtd.appendChild(ovtd_val);
		}
		if(params.extraval){
			ovtd.appendChild(params.extraval);
			params.extraval = null;	//クリアしておかないと後続のtdにどんどん付け替えられる
		}
	}
	//setup refined microdata 2020-02-26
	function set_microdata_prop(otd){
		var pqm, mdprop;	//prop qname match, microdata prop
		if(!(pqm = params.pqname.match(/^schema:(.+)/))) return;
		mdprop = pqm[1] === "relatedLink" ? "url" : pqm[1];
		if(pqm[1] === "latitude") tbody.setAttribute("data-type", "Place");
		if(mdprop){
			otd.setAttribute("itemprop", mdprop);
			if(mdprop === "provider"){
				otd.setAttribute("itemscope", "");
				otd.setAttribute("itemtype", "http://schema.org/Organization");
			}
		}
	}
	
};

/**
 * setup the td element of the object, according to its type or property
 * @param {Object} obj	one RDF object to process
 * @param {String} prop	property URI of this object
 * @param {String} subj	subject URI of this object
 * @param {String} pqname	QName of the property
 * @param {Object} params	wapper object to return extraval as its prop
 * @param {DOMNode} tbody	ancestor tbody element
 * @return {DOMNode|Array}	(array of) DOM node to be the content of the td element for this object
 */
JsonRDFFormatter.prototype.set_object_tdval = function(obj, prop, subj, pqname, params, tbody){
	var that = this, m, span;
	if((span = test_mainvalue(obj.value, pqname))){
		//params.ovtype = obj.type;	//set obtype for later use 2024-11-11
		return span;
	}else if((span = test_nonsubj(obj.value, prop, tbody, params))){
		//params.ovtype = "nonsubj";
		return span;
	}else{
		//params.ovtype = "external";
		return test_external(obj.value, prop, tbody, params);
	}
	
	///// literal or value as the subject in the result
	function test_mainvalue(val, pqname){
		if(obj.type === "literal" || obj.type === "typed-literal"){
			var span = that.sq_formatter._formatNode(obj, "o");
			if(val.length > 1000) span.classList.add("scl");
			if(pqname === "schema:description") Util.hilite(span);
			return span;
			
		}else if(that.rdfjson[val]){
			////val uri has its own object, i.e. nested property
			that.num_label_cand++;	//count number of non-literal result vals
			//URI that is also a subject in this graph
			if(!that.is_home_uri) return that.format_one_uri(val, prop, pqname) ;
			
			//special for home resource
			var po = that.rdfjson[val],	//Resources of this URI
			keys = Object.keys(po);
			//not call to that.set_label_wrapper hrere 2020-08-25
			//not to further process when more proc e.g. ask_wikidata to avoid arbitrary labels 2020-06-25
			if(that.is_home_uri === "ask_wikidata") that.uris.proced.push(val);	//ensure _formatURI on format_one_uri
			var span = that.format_one_uri(val, prop, pqname);
			if((m = val.match(/http:\/\/(ja\.)?dbpedia\.org\/resource\/(.*)/))
				&& typeof(that.is_home_uri) !== "string"
			){
				that.addex.wikipedia_link(span, m[1], m[2]);
			}
			return span;
		}
		return null
	}
	///// non-literal value, which is not the subject (key) of other triples in the result
	function test_nonsubj(val, prop, tbody, params){
		if(prop === that.geo.prop.geo || prop === that.geo.prop.alt){
			//geo.alt = test 2024-11-25
			//that.geo.count++;
			tbody.has_map = true;
			return [
				that.sq_formatter._formatURI(obj, "o", 2),	//render actual geo prop value as normal URI
				that.addex.gen_geo_table(val)	//then add further lat/long etc and a map
			];
		}else if(prop === that.ns.schema + "item" && (that.rdftype === "展覧会" || that.uris.tgrsrc.match(/#chap-\d+$/))){
			//add image to exhibition item 2021-08-15
			tbody.has_map = true;
			return [
				//that.addex.sub_image(val),	//add the thumbnail of the exhibited item
				that.addex.subitem_thumb(subj, obj, params),	//extended to add thumbnail from sibling property 2022-09-22 (asagao)
				that.sq_formatter._formatURI(obj, "o", 2)	//render actual prop value as normal URI
			];
		}else if(params && params.pprop === that.ns.schema + "item" && prop === that.ns.schema + "image"){
			//test add image for GAC 2022-02-14	??
			tbody.has_map = true;
			return [
				Util.img.gen_fig(val, "subimage", null, "additional image"),	//add the thumbnail of the exhibited item
				that.sq_formatter._formatURI(obj, "o", 2, "", true)	//render actual prop value as direct link URI
			];
		}else if(obj.type === "bnode"){
			//not in rdfjson means no further nest values
			var span = Util.dom.element("span", "structured values not fetched "),
			anc = Util.dom.element("a");
			if(that.is_virtuoso === "default"){
				//if non CBD mode, try it to fetch structured values. 2022-01-21
				anc.href = location.href + "&dmode=CBD";
				anc.innerHTML = "(use <abbr title=\"Concise Boundary Description\">CBD</abbr> mode)";
				anc.title = ["空白ノードの先のプロパティも取得するモード", "CBD mode fetches bnode properties as well"][that.langidx];
			}else{
					//otherwise 
				anc.href = "?describe=" + subj;
				anc.innerText = "(see subject URI for more)";
			}
			span.className = "structbnode";
			span.appendChild(anc);
			return span;
		}
		return null;
	}
	////// ther rest is external URI
	function test_external(val, prop, tbody, params){
		that.num_label_cand++;
		var sfxoption;
		if(that.link_sfx) that.link_sfx.forEach(function(def){
			//eg. add geohash parameter
			if(val.substr(0, def.len) === def.ns){
				sfxoption = def.sfx;
				return;
			}
		});
		var ires,
		is_dlink = (that.dlink_props.includes(prop) && !val.match(that.non_dlink_pat)),	//that.askex.map_pat
		subobj = that.rdfjson[subj], stype,	//for isPartOf as IIIF
		span = that.sq_formatter._formatURI(obj, "o", 2, sfxoption, is_dlink);
		//add more info for IIIF etc
		if((ires = Util.iiif.is_manifest_uri(val))){
			if(that.use_iiif_viewer){
				that.addex.iiif_link(span, ires[0], ires[1]);
				that.addex.test_url_type(span, val, Util.iiif.pseudo);	//notify pseudo manifest 2022-08-22
			}
		}else if(val === "http://iiif.io/api/presentation/2#Manifest" && prop === (that.ns.rdf + "type")){
			//in case manifest uri itself is target uri
			that.addex.iiif_link(span, subj);
		}else if((prop === that.ns.schema + "isPartOf") &&
			subobj && (stype = subobj[that.ns.rdf + "type"]) &&
				stype[0].value === "http://iiif.io/api/presentation/2#Canvas"
		){
			//fix non existing subobj 2023-09-05, keep isPartOf for dist[prop] 2024-04-16
			that.addex.iiif_link(span, val, subj);
		}else if(val.match(/\/canvas\/.*/)){
			that.addex.test_iiif(span, val);
			
			
		}else if(that.props.typeinfo.includes(prop) ||
			that.props.typeinfo.includes(params.pprop+";"+prop)	//set of parent property and current property 2023-11-15
		){
			//add type info for a media url, and schema:url val which not handled by askex.proc
			that.addex.test_url_type(span, val, "same graph");
			
		}else if(that.props.dist[prop] && val.match(that.props.dist[prop])){
			//indirect description 2020-09-03
			params.extraval = that.addex.desciption_sub_table(val, tbody, params);
			
		}else if(val.match(new RegExp("^" + that.uris.tgrsrc + "#"))){
			//indirect description 2020-09-03
			//simple append results in a table inside a span
			params.extraval = that.addex.desciption_sub_table(val, tbody, params);
			
		}else if(prop === that.ndc.prop && val.match(/ndc\d?[#\/]((\d)[\d\.]+)/)){
			//NDC
			that.ndc[RegExp.$2].push(RegExp.$1);
			
		}else if(val.match(/http:\/\/(ja\.)?dbpedia\.org\/resource\/(.*)/)){
			//wikipadia (dbpedia)
			that.addex.wikipedia_link(span, RegExp.$1, RegExp.$2);
			
		}
		return span;
	}
};

//add more info besed on current/parent property (mostly geo related, but also license description)
JsonRDFFormatter.prototype.on_prop = {
	app: null, uris: null, ns: null, geo: null, rdftype: null, addex: null, 
	//init is called at initdef.set_base
	init: function(app){
		this.app = app;
		//makes important properties accessible with 'this'
		this.uris = app.uris;
		this.ns = app.ns;
		this.geo = app.geo;
		this.rdftype = app.rdftype;
		this.addex = app.addex;
	},
	/**
	 * additional property test (mostly geo related, but also license description)
	 * property is tested at ancestor format_one_prop once for a property. this method is activated for each property value
	 * @param {Integer} i	object position
	 * @param {Object} po	property-object set of current resource
	 * @param {Object} spo	{subj: subject URI of this property, prop: property to process, obj: current target object}
	 * @param {Object} pa	parent objects {prop: parent property URI of the current resource (null if top level), 
	 	table: ancestor table to append result tbody (to check has_map etc.),
	 	ancestor_table: closest parent of pa.table or null}
	 * @param {Object} ovtd	object value td = HTML td element for property value
	 * @param {Object} myoval	value of current one object
	 */
	proc: function(i, po, spo, pa, ovtd, myoval){
		var geo_tested = false;
		switch(spo.prop){
		case this.ns.schema + "latitude":
		case this.geo.wgsprop.lat:	//2022-08-21
			if(pa.ancestor_table && pa.ancestor_table.has_map) break;
			//if there is a geocoordinate --> direct geo or fetched result.
			//See proc_json() in display_result for fetched geo
			var coverobj = this.geo.cover_obj[spo.subj] || po[this.geo.prop.cover] || po[this.geo.prop.within] || null,
			hash = coverobj ? Util.uri.split(coverobj[0].value, true) : null,
			msubj = spo.subj.match(/geohash\.org\/(.+)$/);
			//hash length is the precision of the wihin region = one level heigher than the place
			//if not region geo, or precision is better than prefecture level
			this.geo.procd_subj.push(spo.subj);
			//show a map
			Util.map.setup(ovtd, myoval, po, this.ns, this.rdftype, hash, msubj ? msubj[1] : null, (spo.prop===this.geo.wgsprop.lat ? this.geo.wgsprop.long : null));
			//to avoid redundant map in one spatial table
			if(pa.ancestor_table) pa.ancestor_table.has_map = true;
			else pa.table.parent_has_map = true;	//pa.table not yet attached to the DOM tree
			geo_tested = true;
			break;
			
		case this.geo.prop.cover:
			if(!po[this.geo.pseudop.lat] || pa.table.has_map) break;
			//gerCoveredBy of indirect ref to location
			var hashm = myoval.match(/geohash\.org\/(.+)$/),
			pseudopo = {lat: po[this.geo.pseudop.lat], long: po[this.geo.pseudop.long]};
			Util.map.setup(ovtd, null, pseudopo, this.ns, this.rdftype, hashm[1]);
			pa.table.has_map = true;
			geo_tested = true;
			break;
			
		case this.geo.prop.loc:
			//if geolocation node itself
			this.prep_geo_cand(ovtd, po, spo.subj, {"prop": spo.prop, "subj":null}, true);
			geo_tested = true;
			break;
			
		case this.app.acsinfo.prvprop:
			if(pa.prop !== this.app.acsinfo.pprop) break;
			//access provider
			this.prep_geo_cand(ovtd, po, myoval, spo, true);
			this.app.acsinfo.provider.push(myoval);
			geo_tested = true;
			break;
			
		case this.ns.schema + "abstract":
			if(!this.app.askex.rstypes.includes(this.rdftype)) break;
			//excerpts of abstract for licese description
			ovtd.appendChild(Util.dom.element("a", "(read full on the original page)", {"href": spo.subj}));
			break;
			
		case this.ns.schema + "license":
			this.addex.if_indiv_policy(ovtd, myoval);
			break;
			
		case this.ns.schema + "category":
			this.app.category = Util.uri.split(spo.obj.value, true);
			break;
			
		case this.ns.schema + "url":
			//version link (eg. kindai english page) 2022-05-14
			this.addex.version_link(ovtd, myoval);
			break;
		}
		if(!geo_tested && pa.prop === this.geo.prop.strct && i===0){
			//if a spatial node found, save info for possible map disp
			if(spo.prop === this.geo.prop.region) this.prep_geo_cand(ovtd, po, myoval, spo, false);
			else if(spo.prop === this.geo.prop.val) this.prep_geo_cand(ovtd, po, myoval, spo, false);
			//seeAlso in spatial may point location entity
			else if(spo.prop === this.ns.rdfs + "seeAlso") this.prep_geo_cand(ovtd, po, myoval, spo, true);
		}
	},
	///// hendles geo/map related data
	/**
	 * save spatial relation for later map disp. See find_best_geo()
	 * @param {Object} otd	<td> element of the structured node
	 * @param {Array} po	property-obect set of the structured node
	 * @param {String} val	object value of geo property
	 * @param {Object} spo	{subj: subject URI/bNode Id of the node, prop: property of geo value}
	 * @param {Boolean} need_loc_prop	whether schema:location prop needed before schema:gen
	 */
	prep_geo_cand: function(otd, po, val, spo, need_loc_prop){
		if(this.geo.cand_subj.includes(spo.subj)){
			//if the subject is already processed (i.e. structured node was registered as cand) only add otd of this property
			this.geo.candreg[spo.subj].otds[spo.prop] = otd;
			return;
		}
		//the rest is processed only once per one structure node
		this.geo.cand_subj.push(spo.subj);
		var regionp = this.geo.prop.region,
		regionv = po[regionp] || null,
		thisv = regionv ? regionv[0].value : val,
		geov = po[this.geo.prop.geo] || null,	//if struct node has schema:geo
		within = po[this.geo.prop.within] || po[this.geo.prop.cover] || null,
		relv = "",
		cand = {
			//prop is the heighest precision property in the structure nod
			"prop": geov ? this.geo.prop.geo : (regionv ? regionp : spo.prop),
			"value": thisv, 	//geo prop value
			"subj": spo.subj,	//subject of the prop (the node), or null if called from schema:location
			"rel": relv ? relv[0].value : "",	//relationType of the node
			"otds": {},	//<td> of the node
			"locprop": need_loc_prop ? this.geo.prop.loc : null	//schema:location
		};
		cand.otds[spo.prop] = otd;
		//try to use better precision
		if(within) cand.hash = Util.uri.split(within[0].value, true);
		var segment;
		if(spo.prop === this.ns.rdfs + "seeAlso"){
			segment = "es";
		}else if(spo.prop === regionp){
			segment = "pr";
		}else if(spo.prop === this.ns.schema + "provider"){
			segment = "ap";
		}else{
			segment = "gl";
		}
		//order by precision
		if(cand.hash && cand.hash.length >= 5) this.geo.cand[segment].unshift(cand);
		else this.geo.cand[segment].push(cand);
		this.geo.candreg[spo.subj] = cand;	//register cand by its subject in order to update the otds values
		this.geo.candcount++;
	},
	/**
	 * select geo object to add map from candidates prepared by prep_geo_cand. to be called from proc_json
	 * @return {Object}	contains otd, val, lprop, subj to be used in AddExtraInfo.geo_table
	 */
	find_best_geo: function(){
		//if no direct geo value found and has spatial value
		var cands = {val:[], lprop: [], otd: null}, seglen, csubj;
		for(var segment in this.geo.cand) if((seglen = this.geo.cand[segment].length)){
			var cseg = this.geo.cand[segment];
			if(segment === "ap"){
				//generate map for access provider immediately to leave cands for spatial nodes
				var cd = cseg[0];
				this.addex.geo_table(cd.otds[cd.prop], [cd.value], [cd.locprop], true);
				this.geo.candcount--;
				continue;
			}else for(var i=0; i<seglen; i++){
				if(this.geo.procd_subj.includes(cseg[i].subj)) continue;
				//if schema:geo exists, deligate to geo value node (otherwise redundant lat/long info presented)
				else if(cseg[i].prop === this.geo.prop.geo) continue;
				if(cands.val.length === 0){
					//first priority
					cands.val.push(cseg[i].value);
					cands.lprop.push(cseg[i].locprop);
					cands.otd = cseg[i].otds[cseg[i].prop];
					csubj = cseg[i].subj;
				}else if(cseg[i].subj === csubj){
					//add one more cand if same subj node
					cands.val.push(cseg[i].value);
					cands.lprop.push(cseg[i].locprop);
					return cands;
				}
			}
		}
		if(cands.val.length) return cands;
		//console.log("unkown segment in geo cand", this.geo.cand);
		return null;
	}
};

////@@ JSON format conversion
JsonRDFFormatter.prototype.json = {
	is_virtuoso: null,
	//init is called at initdef.set_base
	init: function(app){
		this.is_virtuoso = app.is_virtuoso;
	},
	/**
	 * converts SPARQL result JSON to RDF/JSON (Talis)
	 * See https://www.w3.org/TR/rdf-json/ for RDF/JSON details
	 * @param {Object} json	SPARQL results in JSON format
	 * @return {Object}	RDF/JSON (Talis)
	 */
	toRDFJson: function(json){
		return this.is_virtuoso ? this.binds2rdf(json.results.bindings) : this.any2RDFJson(json);
	},
	/**
	 * actucal conversion from JSON query results bindings to RDF/JSON
	 * @param {array} bindings	JSON results array
	 * @return {Object}	converted RDF/JSON
	 */
	binds2rdf: function(bindings){
		var res = {};
		bindings.forEach(function(binding){
			var sv = (binding.s || binding.S).value,
			pv = (binding.p || binding.P).value,
			o = (binding.o || binding.O);
			if(o.type === "uri" && o.value.substr(0, 2) === "_:") o.type = "bnode";
			if(!res[sv]) res[sv] = {};
			if(!res[sv][pv]) res[sv][pv] = [];
			res[sv][pv].push(o);
		});
		return res;
	},
	/**
	 * in case resulting json has different name for SPO. 結果JSONのキーがs,p,oではなくsubject,predicate,objectであるタイプをRDF/JSONに変換する
	 * @param {Object} json	query result json from an endpoint
	 * @param {Boolean} ucvar	true if 1st char of bind variables are Uppercase
	 * @return {Object}	converted RDF/JSON
	 */
	wdToRDFJson: function(json, ucvar){
		var res = {},
		vars = ucvar ? {"s": "Subject", "p": "Predicate", "o": "Object"} :
			{"s": "subject", "p": "predicate", "o": "object"};
		json.results.bindings.forEach(function(binding){
			var sv = binding[vars["s"]].value,
			pv = binding[vars["p"]].value,
			o = binding[vars["o"]];
			if(o.type === "uri"){
				if(o.value.substr(0, 2) === "_:") o.type = "bnode";
			}
			if(!res[sv]) res[sv] = {};
			if(!res[sv][pv]) res[sv][pv] = [];
			res[sv][pv].push(o);
		});
		return res;
	},
	//find appropriate variables type and convert to RDF/Json
	any2RDFJson: function(json){
		if(json.head.vars.includes("subject")) return this.wdToRDFJson(json);
		else if(json.head.vars.includes("Subject")) return this.wdToRDFJson(json, true);
		else return this.binds2rdf(json.results.bindings);
	}
}


//function called from proc_json after main table rendered.
//can override as "JsonRDFFormatter.prototype.postscript = function(div){...}" in later script
JsonRDFFormatter.prototype.postscript = function(div){
	if(!this.is_home_uri){
		//get description from external URI
		this.askex.proc(div);
	}
}
//function called from addex.late_table after generating nested table.
JsonRDFFormatter.prototype.nest_postscript = function(table){
	//override as you like
}


////@@ misc utils as independent object
var RDFFormatterTools = function(app){
	this.app = app;	//JsonRDFFormatter
	//makes important properties accessible with 'this'
	this.uris = app.uris;
	this.ns = app.ns;
	this.showrows = app.showrows;
	this.rdfjson = app.rdfjson;
	this.has_target_resource = app.has_target_resource;
	this.rev_rdfjson = null;	//incoming properties
};
RDFFormatterTools.prototype = {
	////@@ incoming properties
	/**
	 * test for incoming properties, called from format_one_uri (possibly part of AskExternal) 2021-10-20
	 * @param {String} uri	uri in question
	 * @param {Object} rjson	RDF Json for the uri
	 * @param {Boolean} mark_tg_done	whether to mark uri as processed. true if called after AskExternal, false for virtuoso default mode (get incoming triples as well on first query)
	 * @return {Boolean}	true if set rev_rdfjson for the uri
	 */
	test_reverse: function(uri, rjson, mark_tg_done){
		//if(!this.rev_rdfjson) this.rev_rdfjson = this.app.rev_rdfjson;
		var rprops = Object.keys(rjson),
		robj = rjson[rprops[0]];
		if(rprops.length > 1 || robj[0].value !== this.uris.tgrsrc){
			console.log(uri, rjson, rprops.length, robj);
			return false;
		}
		if(!this.rev_rdfjson) this.rev_rdfjson = {};
		if(!this.rev_rdfjson[rprops[0]]) this.rev_rdfjson[rprops[0]] = [];
		this.rev_rdfjson[rprops[0]].push({"type": "uri", "value": uri});
		//if called after AskExternal, target uri is already processed on primary query
		if(mark_tg_done) this.uris.proced.push(uri);
		return true;
	},
	/**
	 * add reverse table for incoming properties, called from format() 2021-10-20
	 * @param {DOMNode} div	<div> element to append the resulting table
	 */
	proc_rev_table: function(div){
		if(!this.rev_rdfjson) return;	//if no incoming property, do nothing
		
		var rtable = Util.dom.element("table"),
		pa = {"prop": null, "table": rtable, "pdescr": {}};
		this.set_table_caption(rtable, this.uris.tgrsrc, "revprops", "Incoming properties for ");
		Util.dom.prepare_desc_table(rtable);
		this.order_props(this.rev_rdfjson, this.app.proporder).forEach(function(p){
			var tbody = this.app.format_one_prop(this.rev_rdfjson, {"prop": p, "subj": "reverse"}, pa);
			rtable.appendChild(tbody);
			//if(!ttype) ttype = tbody.getAttribute("data-type") || ""; //null;
		}, this);
		div.appendChild(rtable);
	},

	/**
	 * confirm the target resource URI and the order of process URI list
	 * @param {Array} uris	URI list to process (in this.rdfjson)
	 * @return {Array}	possibly re-ordered uri list
	 */
	confirm_tgsrc: function(uris){
		if(!this.rdfjson) this.rdfjson = this.app.rdfjson;
		if(this.uris.tgrsrc.substr(0,1) === "?"){
			//describe variables and set "?" on snorql.set_desc_param 2022-08-17
			this.uris.tgrsrc = this.uris.primary = uris[0];	//if descr vars, use the first uri in the results
			if(this.uris.tgrsrc === "?"){
				//rewrite h2 (when tgrsrc was "?" after variable describe)
				var h2 = document.querySelector("h2");
				h2.innerText = Util.title.get_tdesc_leader(this) + "<" + this.uris.tgrsrc +">";
				this.app.addex.test_external_link(h2);
			}
		}else if(this.uris.tgrsrc.match(/^(.+)#(access|source)info$/) && this.rdfjson[RegExp.$1]){
			this.uris.tgrsrc = this.uris.primary = RegExp.$1;
		}
		if(!this.rdfjson[this.uris.tgrsrc]) return uris;
		if(!this.has_target_resource){
			if(this.is_virtuoso === "default") test_revrsrs(uris, this);
			uris = [this.uris.primary || this.uris.tgrsrc];	//only target uri should be processed as the top table 2020-03-02 --> primary uri 2021-03-02
			this.has_target_resource = true;
		}
		if(uris[0] !== this.uris.primary){
			//if primary uri (should be processed first in format) is not at the top of the array, reorder (eg. ndlna/entity)
			if(!uris.includes(this.uris.primary)) console.log("no primary uri", this.uris.primary, "in the set", uris);
			else this.reorder_item(uris, this.uris.primary, "unshift");	//needs uris = ?
		}
		return uris;
		
		//for virtuoso default describe mode, which returns incoming triples as well. 2021-12-06
		function test_revrsrs(uris, that){
			var tgpat = new RegExp("^" + that.uris.tgrsrc);
			uris.forEach(function(u){
				if(!u.match(tgpat)){
					if(that.test_reverse(u, that.rdfjson[u], false))
						delete that.rdfjson[u];	//incoming triple is copied to rev_rdfjson, and not treated in the main table
				}
			}, that);
		}
	},
	/**
	 * proc RDF List as flat table (not nested ones) A:called from format_one_uri or B:nested call 2019-04-29
	 * @param {Object} po	property object list of the current node of the list
	 * @param {DOMNode} tbody	tbody to append tr for this list node | undefined if A
	 * @param {Integer} pos	position in the list (1 base) | undefined if A
	 * @param {String} bnid	bnode ID of the list node | undefined if A
	 * @return {DOMNode}	tbody element with each list node as tr/td if A
	 */
	proc_rdf_list: function(po, tbody, pos, bnid){
		if(!tbody){
			//case A
			tbody = Util.dom.element("tbody");
			pos = 1;
		}else{
			//case B
			this.uris.proced.push(bnid);	//avoid re-format for nested URI
		}
		var tr = Util.dom.element("tr"),
		tdnum = Util.dom.element("td", "(" + pos + ")"),
		tdval = Util.dom.element("td"),
		first = po[this.ns.rdf + "first"],
		rest = po[this.ns.rdf + "rest"];
		tdnum.className = "rdflist";
		if(!first || first.length === 0){
			//there must be only one rdf:first
			console.warn("ill-formed RDF List, no rdf:first in list node", pos, po);
			tdval.innerText = "(no rdf:first in list node)";
		}else{
			tdval.appendChild(this.app.set_object_tdval(first[0], this.ns.rdf + "first", bnid));
		}
		tr.appendChild(tdnum);
		tr.appendChild(tdval);
		tbody.appendChild(tr);
		if(first.length > 1){
			console.warn("ill-formed RDF List, more than one rdf:first", pos, po);
		}
		if(!rest || rest.length === 0){
			console.warn("ill-formed RDF List, no rdf:rest in list node", pos, po);
			return;
		}else if(rest[0].value === this.ns.rdf + "nil"){
			//normal end of the list
			return pos === 1 ? tbody : null;	//2020-06-29 added tbody
		}else if(rest.length > 1){
			console.warn("ill-formed RDF List, more than one rdf:rest", pos, po);
		}
		//nest process the next node
		this.proc_rdf_list(this.app.rdfjson[rest[0].value], tbody, pos + 1, rest[0].value);
		if(pos === 1) return tbody;
	},


	/**
	 * add a table caption of described URI (only for non describe and non bnode)
	 * @param {DOMNode} table	the table to add a caption
	 * @param {String} uri	URI of a resource described in the table as a caption
	 * @param {String} pprop	parent property URI of the current resource (undefined if top level)
	 * @param {String} prepend	prepend string for caption (eg. incoming properties)
	 * @return {DOMNode}	generated <caption> element
	 */
	set_table_caption: function(table, uri, pprop, prepend){
		var caption = Util.dom.element("caption");
		if(!uri.match(/^_:/)){
			//caption.appendChild(Util.dom.text(Util.str.trim(uri, 128, [60, 40])));
			//prepare caption only if the uri is not the target resource (which has own h2)
			//though if it is nested (has parent prop) it is assumed to be auth/entity in NDLA call
			if(uri !== Util.tguri || pprop) caption.innerText = Util.str.trim(uri, 128, [60, 40]);
			if(prepend) caption.innerText = prepend + caption.innerText;
			table.appendChild(caption);
		}
		return caption;
	},
	//removed set_label_wrapper in favor of asynchronous addex.labels() at display_result() 2020-08-25
	/**
	 * set wrapper sub <span> element. also be used to show type of a resource (url)
	 * @param {String} val	value to be wrapped
	 * @param {Array} paren	pair of parentheses to wrap the value
	 * @return {DOMNode}	<span> element that contains original value 2023-11-15
	 */
	set_wrapper_content: function(val, paren){
		var label = Util.dom.element("span");
		if(!paren) paren = [" (", ")"]
		label.appendChild(Util.dom.text(paren[0] + val + paren[1]));
		label.className = "subtext";
		return label;
	},
	/**
	 * change display order of properties
	 * @param {Object} po	JSON object of RDF prop-object set
	 * return {Array}	list of property in the order of processing
	 */
	order_props: function(po, proporder){
		var props = Object.keys(po).sort();
		if(proporder) for(var action in proporder){
			proporder[action].forEach(function(p){
				props = this.reorder_item(props, p, action);
			}, this);
		}
		return props;
	},
	/**
	 * re-order an array item
	 * @param {Array} items	array to re-order
	 * @param {String} element	the element of the array to move
	 * @param {String} action	unshift (move the key to first position) or pop (to the last position)
	 * @return {Array}	re-ordered array
	 */
	reorder_item: function(items, element, action){
		var pos;
		if(items[0].substr(0, 2) === "_:"){
			//sometimes bnodes emerges up by Object.keys()
			var bnodes = [];
			while(items[0].substr(0, 2) === "_:"){
				bnodes.push(items.shift());
			}
			items = items.concat(bnodes);
		}
		if((pos = items.indexOf(element)) !==-1){
			var trimed = items.splice(pos, 1);
			items[action](trimed[0]);
		}
		return items;
	},
	/**
	 * 2019-04-28 expand/collapse multi rows of one property
	 * @param {Object} ptd	td element for property
	 * @param {Integer} nrows	number of rows for property values
	 */
	add_toggler: function(ptd, nrows){
		var that = this,
		delta = nrows - this.showrows,
		toggler = Util.dom.element("span", "hide " + delta + " in " + nrows);
		toggler.className = "toggler";
		toggler.addEventListener("click", function(ev){
			that.toggle_rows(ev.target, nrows);
		}, false);
		ptd.appendChild(toggler);
		return toggler;
	},
	/**
	 * toggler to expand/collapse multi rows of a property tbody
	 * @param {Object} o	target of a click event
	 * @param {Integer} nrows	number of rows for property values
	 */
	toggle_rows:function(o, nrows){
		var hidden,
		ptd = o.parentNode,
		tr = ptd.parentNode,
		//delta = nrows - this.showrows,
		labels = this.toggle_rows_label(nrows),
		showpat = new RegExp("^" + labels.show),
		rpos = 1;
		if(o.innerText.match(showpat)){	// /^…show/
			hidden = true;
			//o.innerText = "hide " + delta + " in " + nrows;
			o.innerText = labels.hide;
			ptd.setAttribute("rowspan", nrows);
		}else{
			hidden = false;
			//o.innerText = "…show all " + nrows;
			o.innerText = labels.show;
			ptd.setAttribute("rowspan", this.showrows);
		}
		while((tr = tr.nextSibling)){
			if(!tr.tagName || tr.tagName.toLowerCase() !== "tr") continue;
			if(rpos++ < this.showrows) continue;
			if(hidden){
				tr.style.display='table-row';
			}else{
				tr.style.display='none';
			}
		}
	},
	toggle_rows_label: function(nrows){
		var delta = nrows - this.showrows;
		return {"show": "…show all " + nrows, "hide": "hide " + delta + " in " + nrows};
	}
};


/**
 * add extra info ascynchronously
 * @param {Object} jrdf	calling object, i.e. instance of JsonRDFFormatter
 */
var AddExtraInfo = function(jrdf){
	this.app = jrdf;
	//makes important properties accessible with 'this'
	this.snql = jrdf.snql;
	this.sq_formatter = jrdf.sq_formatter;
	this.uris = jrdf.uris;
	this.langidx = jrdf.langidx;
	this.ns = jrdf.ns;
	this.geo = jrdf.geo;
	this.qh = jrdf.qh;
	this.ndcld = jrdf.ndcld;	//test 2022-10-11
	this.json = jrdf.json;
	
	this.has_primimg = false;	//true if already has a prim image 2024-07-20
	this.td_label_done = [];	//tds whose label was set 2024-07-20
};
//functions of AddExtraInfo
AddExtraInfo.prototype = {
	/////@@ additional information process
	/**
	 * add one image (thumbnail) to the div element, plus ISBN info
	 * @param {DOMNode} div	element node that has the description table
	 * @return {Boolean}	true if image element added
	 */
	primimg_plus: function(div){
		var url, m, tg, isbn, ilen, found = false,
		that = this, imgelt;
		//if(this.has_primimg) return false;
		if((ilen = this.uris.img.length)){
			//if associatedMedia found
			var useimg, thumb = this.uris.thumb;
			//select low resolution image in case multi images are available (dubbed with thumb as met, cleveland)2020-05-26
			if(Object.keys(this.app.media_types).length === 0){
				var sid = setInterval(function(){
					//console.log(that.app.media_types);
					if(Object.keys(that.app.media_types).length >= ilen){
						imgelt = select_one_image(that.uris.img);;
						clearInterval(sid);
					}
				}, 200);
			}
			//if multiple cands (associatedMedias of different resolution)
			else imgelt = select_one_image(this.uris.img);
			found = true;
		}else if(this.uris.thumb){
			//thumbnail uri found
			var thumburl = this.uris.thumb;
			if(thumburl.match(/full\/!?(\d+),\d*\/0/) && RegExp.$1 < 300){	//thumburl.match(/full\/!?1\d\d,(1\d\d)?\/0/
				//if iiif thumbnail and restricted too small (less than 200x200) 2021-07-20->300 and !=optional
				thumburl = thumburl.replace(/full\/(!)?(\d+),\d*\/0/, "full/$1800,/0");
			}
			imgelt = this.prim_image_url(div, null, thumburl);
			found = true;
			
		}else if((url = this.license_badge(this.uris.tgrsrc, "l"))){
			//test of cc logo for license description
			imgelt = this.prim_image_url(div, null, url);
			found = true;
			
		}else if(this.app.has_target_resource &&
			(tg = this.app.rdfjson[this.uris.tgrsrc]) && (isbn = tg[this.ns.schema + "isbn"])
		){
			//a book
			imgelt = this.img_plus_from_isbn(div, isbn[0].value);
			found = true;
		}else found = this.no_imgurl(div, this.uris.tgrsrc);
		if(imgelt) imgelt.addEventListener("load", function(ev){
			that.set_img_toggler(imgelt, div);
		});
		this.has_primimg = found;	//2024-07-20
		imgelt?.setAttribute("alt", found ? "primary image of this item" : "");	//2025-07-05
		return found;
		
		///local function to select the image to display. uses local vars
		function select_one_image(imguris){
			var candimg = [];
			for(var i=0; i<ilen; i++){
				var mtype = that.app.media_types[imguris[i]];
				if(mtype && !mtype.match(/(image|(jpe?g|png|gif|svg)$)/i)) continue;
				else if(mtype === null || imguris[i] === thumb){
					useimg = imguris[i];
					//console.log(useimg, mtype);
					break;
				}else candimg.push(imguris[i]);
			}
			if(!useimg){
				if(candimg[0]) useimg = candimg[0];
				else if(thumb) useimg = thumb;
				else return false;
			}
			if(useimg === thumb) thumb = null;
			return that.prim_image_url(div, null, useimg, thumb);
		}
	},
	//extension point on no image url 2024-10-20
	no_imgurl: function(div, tgurl){
		return false;
	},
	/**
	 * generates an image element and insert as the first child
	 * @param {DOMNode} div	element node that has the description table
	 * @param {Object} option	an object to pass extra parameters e.g. width, recover url
	 * @param {String} url	target image source url
	 * @param {String} recover_url	alternative image url to be used when the target url failed
	 * @return {DOMNode}	<img> element
	 */
	prim_image_url: function(div, option, url, recover_url){
		var figelt = Util.dom.element("figure"),
		imgelt = Util.dom.element("img");
		if(!option) option = {w:100, recover:recover_url};
		if(this.app.snql.uqparam.img){
			//★use alternative image from 'img' query parameter (e.g. specific page in IIIF canvases) 2022-09-23 used for exhib
			imgelt.src = this.app.snql.uqparam.img;
			imgelt.setAttribute("data-orgimg", url);
			imgelt.setAttribute("alt", "replaced primary image of this item");
			imgelt.title = "image was replaced by 'img' query parameter";
		}else{
			imgelt.src = url;
			imgelt.setAttribute("alt", "");
		}
		figelt.className = "primimage";
		//in case if the url (associatedMedia) is a video etc, use thumbnail
		figelt.appendChild(imgelt);
		div.insertBefore(figelt, div.firstChild);
		if(option.no_onerror){
			if(option.title !== false) //titleを設定しない場合はfalseに
				imgelt.title = option.title || "no image info in RDF";
			imgelt.classList.add("still");
		}else{
			Util.img.on_event(imgelt, option);
			figelt.appendChild(Util.img.range_ctrl(imgelt));
			if(option.title) imgelt.title = option.title;
			if(this.app.thmub_tb) this.img_search(this.app.thmub_tb.firstChild.firstChild, figelt);
		}
		return imgelt;
	},
	/**
	 * add thumbnail from sibling property or via sparql (usually called from set_object_tdval) 2022-09-23 (asagao)
	 * esp. in exhib, thumbnail will be fetched from item description via sparql, which is sometimes not sufficient since the item may not included in current endpoint or it may have multiple images i.e. IIIF. In these cases, an itemListElement object node can have its own thumbnail and/or image properties.
	 * @param {String} subj	subject uri of current node (usually bnode)
	 * @param {Object} obj	current object of the subj
	 * @param {Object} params	parameters to process the target <td> (to add img information)
	 * @return {DOMNode}	<figure> element node for the thumbail
	 */
	subitem_thumb: function(subj, obj, params){
		var subimg,	//sibling image/thumbnail of the obj if any
		sps = this.app.rdfjson[subj],	//get rdfjson object for the subj
		thumbobj = sps[this.ns.schema + "thumbnail"],	//find thumbnail for the subj if any
		imgobj = sps[this.ns.schema + "image"];	//find image for the subj if any
		if((subimg = thumbobj || imgobj)){
			//if sibling found
			if(imgobj) params.image = imgobj[0].value;	//if it is an 'image' save it for setting 'img' query param in proc_one_object
			return Util.img.gen_fig(subimg[0].value, "subimage", null, "image of sub item");
		}else{
			//otherwise fetch via sparql
			return this.sub_image(obj.value);
		}
	},
	/**
	 * add the (thumbnail) image of item_url via sparql
	 * @param {String} item_url	url of the item to attatch (thumbnail) image
	 * @return {DOMNode}	<figure> element node for the thumbail
	 */
	sub_image: function(item_url){
		var that = this,
		figelt = Util.dom.element("figure"),	//need here for async return
		query = "select ?img where{<" + item_url + "> <http://schema.org/image> ?img} limit 1",
		binds,
		service = this.qh.set_service(),
		get_image = function(res){
			if(!(binds = that.qh.check_res(res, "img"))) return false;
			//in case if the url (associatedMedia) is a video etc, use thumbnail
			Util.img.gen_fig(binds[0].img.value, "subimage", figelt, "sub image");
		},
		failed =function(res){
			return that.qh.log_error_msg("image url fetche failed", res);
		};
		service.query(query, {success: get_image, failure: failed});
		return figelt;
	},
	/**
	 * try to get book cover image from ISBN, then add image elt if success. 2024-03-13
	 * @param {DOMNode} div	element node that has the description table
	 * @param {String} isbn	ISBN of the book to be described
	 */
	img_plus_from_isbn: function(div, isbn){
		//generic implementation - override for specific book cover API
		return;
	},
	/**
	 * try to get book cover image from ISBN, then add image elt if success. Also add bookinfo from the data
	 * @param {DOMNode} div	element node that has the description table
	 * @param {String} isbn	ISBN of the book to be described
	 */
	img_plus_from_isbn_bd: function(div, isbn){
		//generic implementation - override for specific book info API
		return;
	},
	/**
	 * reuse ONIX/hanmoto data from openbd
	 * @param {Object} onix	an openbd.onix object that has DescriptiveDetail, CollateralDetail etc
	 * @param {Object} hanmoto	an openbd.hanmoto object that has maegakinado, kaisetsu105w etc
	 */
	bookinfo_from_isbn: function(onix, hanmoto){
		if(!onix && !hanmoto) return;
		if(onix.DescriptiveDetail && onix.DescriptiveDetail.Audience){
			var rating = 0;
			onix.DescriptiveDetail.Audience.forEach(function(ai){
				if(ai.AudienceCodeType === "22") rating = Number(ai.AudienceCodeValue);
			});
			if(rating > 0){console.log(onix.DescriptiveDetail.Audience); return;}
		}
		var han_descr,	//hanmoto description text
		otc = onix.CollateralDetail ? onix.CollateralDetail.TextContent : null;	//onix TextContent
		if(!otc && !(han_descr = hanmoto.maegakinado || hanmoto.kaisetsu105w)) return;	//no useful description
		var tcs = {},	//TextContent's
		pelt = document.querySelector("td[itemprop=isbn]").previousSibling,
		ancelt = Util.dom.element("a"),
		parts = this.fndr_util.prepare_parts(ancelt, (otc ? "ONIX TextContent" : "版元ドットコム") + " information");
		this.fndr_util.prepare_anchor(ancelt, pelt, "Book information from openBD ONIX", "📘");//📖
		if(otc){
			otc.forEach(function(tc){
				tcs[tc.TextType] = tc.Text.replace(/！/g, "。");	//register Text w/ TextType as a key
			});
			parts.fbox.appendChild(Util.dom.element("div", tcs["03"] || tcs["02"] || tcs["23"] || ""));
			if(tcs["04"]) parts.fbox.appendChild(Util.dom.element("div", "【目次】\n" + tcs["04"]));	//table of contents
		}else parts.fbox.appendChild(Util.dom.element("div", han_descr));
		parts.finder.classList.add("bookinfo");
		pelt.appendChild(parts.finder);
	},
	/**
	 * add IIIF viewer link and logo
	 * @param {DOMNode} span	HTML element to add link and logo
	 * @param {String} manifest	IIIF manifest url
	 * @param {String} canvas	url of specific Canvas in the IIIF manifest if any
	 */
	iiif_link: function(span, manifest, canvas){
		var iiif_link = Util.dom.element("a");
		iiif_link.href = Util.iiif.set_viewer_link(manifest, canvas, true);
		if(!Util.iiif.logo) Util.iiif.logo = Util.iiif.gen(16);
		iiif_link.title = "View this manifest with a IIIF viewer";
		iiif_link.appendChild(Util.iiif.logo.cloneNode(true));
		span.appendChild(Util.dom.text(" "));
		span.appendChild(iiif_link);
		span.classList.add("iiif");
	},
	/**
	 * add link icon to Wikipedia which corresponds to DBpedia resource
	 * @param {DOMNode} span	HTML element to add link
	 * @param {String} wpns	Wikipedia namespace (en|ja)
	 * @param {String} wpname	Wikipedia label
	 */
	wikipedia_link: function(span, wpns, wpname){
		var wp_link = Util.dom.element("a"),
		icon = Util.dom.element("img");
		wp_link.href = "https://" + wpns + "wikipedia.org/wiki/" + wpname;
		wp_link.title = "View Wikipedia page for " + wpname.replace("_", " ");
		if(this.app.img){
			icon.setAttribute("src", this.app.relpath + this.app.img.wikipedia);
			icon.setAttribute("alt", "to Wikipedia");
			wp_link.appendChild(icon);
		}
		span.appendChild(Util.dom.text(" "));
		span.appendChild(wp_link);
	},
	/**
	 * set external link for non is_home_uri uris
	 * @param {DOMNode} elt	HTML element to append external link
	 */
	test_external_link: function(elt){
		if(this.is_home_uri) return;
		var span = Util.dom.element("span");
		this.sq_formatter.set_external_link(span, this.uris.tgrsrc);
		elt.appendChild(span);
	},
	/**
	 * 狭い画面で画像を隠せるようにする2024-11-01
	 * @param {Object} figelt	<figure> that holds primary image
	 * @param {Object|boolean} div	<div> that holds <figure>
	 */
	set_img_toggler: function(imgelt, div){
		if(typeof div === "boolean"){
			if(!div) return;
		}else if(!this.calc_img_overlap(imgelt, div)) return;
		var figelt = imgelt.parentElement,
		wocbar = Util.waka.wocbar.set(figelt);
		figelt.insertBefore(wocbar, figelt.firstChild);
	},
	/**
	 * 各行の右セルと画像の重なりをチェックし、文字とオーバーラップがあればtrueを返す
	 * @param {Object} figelt	<figure> that holds primary image
	 * @param {Object|boolean} div	<div> that holds <figure>
	 * @return {Boolean}	文字とオーバーラップがあればtrue
	 */
	calc_img_overlap: function(imgelt, div){
		var dwidth = div.clientWidth,
		figrect = imgelt.getBoundingClientRect(),
		figw = imgelt.width,
		//range = document.createRange(), //range.selectNodeContents(h2)でrange.getBoundingClientRect().widthを得る方法もあるが不安定であった
		canvas = document.createElement('canvas'),
		context = canvas.getContext('2d'),
		font = window.getComputedStyle(div).font;
		context.font = font;
		//まずh2との重なり
		var h2 = document.querySelector("h2"),
		rw = this.get_h2_width(h2, context);
		if(rw + figw > dwidth) return true;
		
		//テーブル各行のセルとの重なり
		var figbottom = figrect.top + figrect.height,
		tbrows = document.querySelectorAll("table.describe tr"),
		//td1w = tbrows[0].firstChild.clientWidth,
		td1w = first_visible_row(tbrows).firstChild.clientWidth,
		res = false;
		Array.from(tbrows).some(function(tr){
			var trrect = tr.getBoundingClientRect();
			if(trrect.top > figbottom) return true;
			rw = context.measureText(tr.lastChild.innerText).width;
			if(td1w + rw + figw > dwidth){
				res = true;
				return true;
			}
		});
		return res;
		
		function first_visible_row(tbrows){
			return Array.from(tbrows).find(row => 
				getComputedStyle(row).display !== "none"
			);
		}
	},
	//h2を2つのspanに分割するなど単純計算できない場合は独自に上書きする
	get_h2_width: function(h2, context){
		return context.measureText(h2.innerText).width;
	},
	
	
	///@@ query more information, mainly (but not limited to) called from set_object_tdval
	/**
	 * query and add type info for the uri (to be used for a value of props.typeinfo property)
	 * @param {DOMNode} span	HTML element to append type info
	 * @param {String} uri	target uri to query type info
	 * @param {String} show_if	target type to show only if match
	 */
	test_url_type: function(span, uri, show_if){
		var that = this, binds, from_graph = "";
		if(show_if === "same graph"){
			//if set, query from only current graph (for OnlineResource type of accessInfo/relatedLink) 2023-11-15
			from_graph = this.app.current_graph ? "FROM <" + this.app.current_graph + "> " : "";
			show_if = "";
		}
		//^ in uri causes an error. e.g. in arc_nishikie-UCB_2_1_10_016QM01_001
		var query = "SELECT ?type " + from_graph + "WHERE {<" + uri.replace('^', '%5E') + "> a ?type .}",
		show_type = function(val){
			if(show_if && !val.match(RegExp(show_if))) return;	//e.g. pseudo iiif manifest 2022-08-22
			var tlabel = that.app.tools.set_wrapper_content(val.replace(/^.*?([^\/#]+)+$/, "$1"), ["〔","〕"]);
			span.appendChild(tlabel);
			if(RegExp.$1 === "Manifest" && !span.classList.contains("iiif")) that.iiif_link(span, uri);
			else if(show_if === Util.iiif.pseudo) span.querySelector("svg").style.filter = "opacity(0.5) grayscale(1)";
		};
		this.qh.handler(null, query, function(res){
			if((binds = that.qh.check_res(res, "type info", uri)) === false) return false;
			var bind = binds[0] || null;
			if(bind && bind.type.value){
				that.app.media_types[uri] = bind.type.value
				show_type(bind.type.value);
			}else{
				that.app.media_types[uri] = null;
			}
		});
	},
	/**
	 * try to find IIIF manifest from a canvas uri (asynchronous)
	 * @param {DOMNode} span	HTML element to append IIIF manifest link
	 * @param {Strintg} canvas	a canvas uri in question
	 */
	test_iiif: function(span, canvas){
		var that = this, binds,
		query = "SELECT ?type ?manifest WHERE {<" + canvas + "> a ?type ; " +
		"<" + this.ns.schema + "isPartOf> ?manifest .}";
		this.qh.handler(null, query, function(res){
			if(!(binds = that.qh.check_res(res, "manifest from " + canvas))) return false;
			if(!binds[0].manifest.value) return that.qh.log_error_msg("no manifest found", res);
			that.iiif_link(span, binds[0].manifest.value, canvas);
		});
	},
	/**
	 * test if a map already generated, then add a table of a map for post fetched
	 * @param {DOMNode} target_td	HTML element to append geo table
	 * @param {Array} uris	array of entity / location / geohash uris
	 * @param {String} locprops	property qname that relate target entity to its location, e.g. schema:location
	 * @param {Boolean} via_bnode	true if geo resource is a blank node
	 */
	geo_table: function(target_td, uris, locprops, via_bnode){
		var parent_table = target_td.closest("table");
		//to avoid redundant map in one spatial table
		if(parent_table.has_map) return false;
		target_td.appendChild(this.gen_geo_table(uris, locprops, via_bnode));
		target_td.classList.add("extraval"); //2024-11-15
		//if(!uris) parent_table.has_map = true;
	},
	/**
	 * query lat/long/within of one location from a geo property and add a table w/ a map
	 * @param {Array} uris	array of entity / location / geohash uris
	 * @param {String} locprops	property qname that relate target entity to its location
	 * @param {Boolean} via_bnode	true if geo resource is a blank node
	 */
	gen_geo_table: function(uris, locprops, via_bnode){
		var geoprop = this.geo.prop.geo,
		query = "SELECT DISTINCT * WHERE {",
		uri;
		if(via_bnode){
			//uris, locprops are sets (two candidates) for bnode
			var uri = uris.shift(),
			locprop = locprops.shift(),
			bindp = "BIND(URI(\"" + this.geo.prop.cover + "\") as ?p)",
			latprop = this.geo.prop.lat,
			longprop = this.geo.prop.long,
			qgroup = one_qgroup(uri, locprop, bindp);	//first priority query
			query += (uris.length === 0 ? qgroup :
			"{" + one_qgroup(uris[0], locprops[0], bindp) + "} UNION {" + qgroup + "} ");	//if 2uris, 2nd priority query
		}else{
			uri = uris;
			//else the uri is of a geohash (=geocoord) ie query is <uri> [?p ?o]
			query += "BIND(<" + uri + "> as ?s) ?s ?p ?o";
		}
		query += "}";
		//console.log(query);
		return this.later_table(uri, query, "geo props", via_bnode, 0);
		//build group pattern
		function one_qgroup(myuri, locprop, bindp){
			var qg = "BIND(<" + myuri + "> as ?s)\n";
			//if the uri is of an entity, then query is <uri> schema:location/schema:geo [?p ?o]
			if(locprop) qg += "?s <" + locprop + "> ?loc .\n" +
			"{" + bindp + " ?loc ?p ?o .\n?o <" + latprop + "> ?olat ; <" + longprop + "> ?olong}\n" +
			"UNION {?loc <" + geoprop + "> ?gh . ?gh ?p ?o }";
			//if the uri is of a location, then query is <uri> schema:geo [?p ?o]
			else qg += "{" + bindp + " ?s ?p ?o}\nUNION {?s <" + geoprop + "> ?gh . ?gh ?p ?o }";
			return qg;
		}
		
	},
	/**
	 * add description table to indirect statements
	 * e.g. advertisement about a book 2020-09-03 or sub-contents (#frag of main item)
	 * Snorqldef.ldb.dist_propsプロパティ値もしくは主アイテムのフラグメントであるURIの入れ子記述テーブルを追加する。
	 * @param {String} uri	value URI of the dist_props property or #frag of main item
	 * @param {DOMNode} tbody	ancestor tbody element
	 * @param {Object} params	ancestor tbody element
	 * @return {DOMNode}	description table element
	 * @param {Object} params	some values from format_one_prop
	 */
	desciption_sub_table: function(uri, tbody, params){
		if(this.app.uris.proced.indexOf(uri) !== -1) return;
		else if(params.nest >= 1) return;	//二重入れ子にはしない
		var query = "DESCRIBE <" + uri + ">";
		return this.later_table(uri, query, tbody, false, params.nest);
	},
	/**
	 * get p/o of a URI (e.g. geo which is not bnode and cannot get p/o as CBD) and generate nested table asynchronously
	 * 主アイテムのdescribeでは取得できないリソースについて、非同期でdescribeクエリを送り、サブテーブルとして追加する
	 * @param {String} uri	URI of (the parent node of) the subject to fetch further p/o
	 * @param {String} query	query string to get p/o to fill the table
	 * @param {String|DOMNode} pinfo	target property (parent of uri, or prop of uri if via_bnode) 
			or ancestor tbody (in case of desciption_sub_table)
	 * @param {Boolean} via_bnode	set if to obtain target p/o as prop [?p ?o] . Use when fetch geocoord of an entity
	 * @param {Integer} nest	level of nested call
	 * @return {DOMNode}	table element of the p/o
	 */
	later_table: function(uri, query, pinfo, via_bnode, nest){
		var that = this, binds,
		prop = typeof(pinfo) === "string" ? pinfo : "",
		job_label = prop || "extra po",
		table = Util.dom.element("table"),
		test_rdfjson = !this.app.is_virtuoso;	//accept RDF/JSON results for non virtuoso endpoint 2021-02-09
		//query asynchronous
		this.qh.handler(null, query, function(newres){
			if(!(binds = that.qh.check_res(newres, job_label, uri, false, test_rdfjson))) return false;	//"no po found for " + uri
			//prepare solution object for the uri in rdfjson
			var loc, gh, latlon = {}, rdfj, is_describe;
			if(query.match(/^describe/i)){
				//e.g. called from desciption_sub_table
				var sublabel,
				ptd = table.parentNode;
				if(binds.length === 1 && binds[0].p.value === that.ns.rdfs + "label"){
					//if only rdfs:label presents, make it a subtext span instead of a table
					ptd.replaceChild(that.app.tools.set_wrapper_content(binds[0].o.value), table);
					//display_result→labelsと二重になる恐れがあるのでtd_label_doneに追加する。2024-10-28
					that.td_label_done.push(ptd);
					return;
				}else{
					//add sub-table toggler since sub-table might be too big to glasp entire structure of the item itself
					//it is added to value description = there is a value node even when sub-table is hidden 2021-02-14
					sublabel = Util.dom.element("span", "", {"class": "subtext"});	//label to display when table is closed
					ptd.insertBefore(sublabel, table);
					ptd.insertBefore(gen_toggler(table, sublabel), table);
				}
				is_describe = true;
				that.app.saved.rdfjson.push(that.app.rdfjson);
				if(binds[0] === "rdfjson") that.app.rdfjson = binds[1];
				else if(binds[0] === "bindings") that.app.rdfjson = that.json.binds2rdf(binds[1]);
				else that.app.rdfjson = that.json.binds2rdf(binds);
			}else{
				//e.g. called from gen_geo_table
				//note toggler is not attached to the geo table
				is_describe = false;
				var rdfj_s = binds[0] === "rdfjson" ? binds[1] : proc_binds(binds, loc, gh, latlon);
				//then select result the sets of appropriate place (subject)
				var lkey = Object.keys(rdfj_s),
				rdfj = rdfj_s[uri] || rdfj_s[lkey[0]],
				upos = that.uris.proced.indexOf(uri);
				//in case lat/log is taken from proced uri resource (e.g. target uri)
				if(upos !== -1) that.uris.proced.splice(upos, 1);
				//then set caption for bnode
				if(via_bnode) set_bnode_caption(rdfj, uri, lkey, latlon, loc, gh);
				//uri was not set before query for bnode
				that.app.rdfjson[uri] = rdfj;
			}
			//then generate a nested table
			that.app.format_one_uri(uri, null, "", table, nest + 1);	//increment nest level to avoid overly nested table
			that.app.uris.proced.push(uri);	//add proced uris here to avoid dup process
			//if(!is_describe) Util.map.refresh();
			if(prop === "geo props") Util.map.refresh();
			else if(that.app.exlabel.fetch === "+prop") that.prop_labels();	//while labels() fetch nested elts with optional, prop_labels() relay on proptds which generated on actual spo
			if(!that.has_primimg){
				//if parent doesn't have an image, try to find image and append to the first value <td> 2024-07-20
				var tgttd = table.querySelector("tr").childNodes[1];
				if(that.primimg_plus(tgttd)) tgttd.classList.add("with_pimg");
			}
			if(that.app.exlabel.fetch) that.labels(uri);	//add value labels for nested table 2024-07-20
			that.prop_desc_label(table);
			that.app.nest_postscript(table);	//2024-11-13
		});
		//return table (and display) not waiting query result
		return table;
		
		//// local functions
		// prepare solution object for the uri in rdfjson
		function proc_binds(bindings, loc, gh, latlon){
			if(test_rdfjson && bindings[0] === "bindings") bindings = bindings[1];
			var rdfj_s = {}, done_prop = {};
			//add result p/o to RDFJson object
			bindings.forEach(function(bind){
				var s = bind.s.value,
				p = bind.p.value;
				//assuming that higher priority query result was returned first in the solution sets
				//not necessarily. So, first store a set by its subject (s)
				if(!rdfj_s[s]){
					rdfj_s[s] = {};
					done_prop[s] = [];
				}else if(done_prop[s].indexOf(p) !== -1) return;
				done_prop[s].push(p);
				if(bind.loc && !loc) loc = bind.loc;
				if(bind.gh && !gh) gh = bind.gh.value;
				if(!rdfj_s[s][p]) rdfj_s[s][p] = [];
				rdfj_s[s][p].push(bind.o);
				//console.log(p, bind.s.value, latlon);
				if(bind.olat && !rdfj_s[s][that.geo.prop.lat]){
					//lat/long of geoGoveredBy
					rdfj_s[s][that.geo.pseudop.lat] = [bind.olat];
					rdfj_s[s][that.geo.pseudop.long] = [bind.olong];
				}
			});
			return rdfj_s;
		}
		// set caption for bnode
		function set_bnode_caption(rdfj, uri, lkey, latlon, loc, gh){
			var caption;
			if(!latlon[uri]) uri = lkey[0];
			//where schema:loc has place:XXX value, not a bnode (though actual subj shuould be its geo)
			if(loc && loc.type === "uri"){
				uri = gh; //loc.value;
				caption = "→ schema:geo → <" + gh + ">";
				if(rdfj[that.ns.schema + "geoCoveredBy"]) delete rdfj[that.ns.schema + "geoCoveredBy"];
			}else{
				//makes clear that those values are not direct properties of this node
				caption = "fetched via " + prop + " of " + that.sq_formatter._toQName(uri);
				if(loc) uri = loc.value.replace(/^nodeID:\/\/(.+)/, "_:$1");
			}
			table.classList.add("viabnode");
			that.app.tools.set_table_caption(table, caption);
			if(rdfj[that.ns.schema + "latitude"] && rdfj[that.geo.pseudop.lat]){
				delete rdfj[that.geo.pseudop.lat];
				delete rdfj[that.geo.pseudop.long];
			}
		}
		//toggles sub-table
		function gen_toggler(target_node, sublabel){
			var is_closed = that.ask_init_toggle_mode(pinfo),	//sub-table to be closed or open initially
			swchar = is_closed ? "⊞" : "⊟",
			span = Util.dom.element("span", swchar, {"class": "switcher"}),
			swlabels = Util.switcher_labels(["入れ子テーブル", "nested table"]);
			span.addEventListener("click", function(){
				if(span.innerText === "⊟"){
					target_node.style.display = "none";
					span.innerText = "⊞";
					sublabel.style.display = "inline";
					span.title = swlabels.show;
				}else{
					target_node.style.display = "table";
					span.innerText = "⊟";
					sublabel.style.display = "none";
					span.title = swlabels.hide;
				}
				if(that.app.cy) that.app.cy.resize();	//＠＠cytoscape　2024-09-01
			}, false);
			if(is_closed){
				table.style.display = "none";
				span.title = swlabels.show;
			}else{
				sublabel.style.display = "none";
				span.title = swlabels.hide;
			}
			return span;
		}
	},
	//sub-table initially closed if parent tbody has multi rows, ie property has multi values (e.g. schema:about)
	ask_init_toggle_mode: function (pinfo){
		//return Util.simple_mode || (pinfo.childNodes.length > 1);	//概要モードの場合も初期状態を閉じる
		return (pinfo.childNodes.length > 1);
	},
	/**
	 * add labels for object resourece. modified to be called after main RDF processed 2020-08-25
	 * プロパティ値について非同期でラベルを取得し、値の脇に付加する
	 * @param {String} uri	subject URI of the main described resource
	 */
	labels: function(uri){
		//setup another query to get labels for each RDF object
		var query = this.app.exlabel.pfxdecl +
		"SELECT DISTINCT " + this.app.exlabel.vars + 
		" WHERE { bind(<" + uri +"> as ?uri) {?uri ?q ?s .} " +
		this.app.exlabel.union(uri, this) +	//UNIONパターンをsnorqldefで上書き定義できる
		//get_more_cond(this) +
		this.app.exlabel.more_cond(uri, this) +
		"?s <" + this.ns.rdfs + "label> ?o ." +	//use rdfs:label for Japanese
		this.app.exlabel.optional	//追加クエリをsnorqldefで定義できる。2024-04-15
		+ "}";
		//generalize fetch and add
		this.get_set_labels(query, this.app.ovtds, true);
		
	},
	/**
	 * get labels for properties if so instructed
	 * プロパティ「名」について非同期でラベルを取得し、プロパティ名の脇に付加する
	 */
	prop_labels: function(){
		//use this.app.proptds instead of passing as arg, since arg value cannot clear original proptds at the last proc
		var props = Object.keys(this.app.proptds).join("> <"),
		query = "SELECT DISTINCT ?s ?o ?en WHERE { " +
		"VALUES ?s {<" + props + ">} " +
		"?s <" + this.ns.rdfs + "label> ?o ." +
		this.app.exlabel.lang_filter

		+ "}";
		this.get_set_labels(query, this.app.proptds, false);
		this.app.proptds = {};	//clear td list for nested call (via later_table)
	},
	/**
	 * snorql_def.jsで定義したパターンでラベルを取得する。2023-02-01
	 * @param {Object} ovtds	object that holds target tds to attach labels
	 * @param {RegExp} uripat	URI pattern of property value <a> to find target <td>
	 * @param {String} qpat	SPARQL query fragment to select the labels
	 * @param {Object} nspfx	optional namespace: uri mapping to add PREFIX
	 * @param {String} tdclass	optional class to set on each <td>
	 */
	get_any_labels: function(ovtds, uripat, qpat, nspfx, tdclass){
		var ndc9, urikeys = {}, tds = {};
		Object.keys(ovtds).forEach(function(subj){
			if(subj.match(uripat)){
				//ndcuris.push(ndc9);
				//urikeys[ndc9] = true;	//if multiple ndc's w/ same code, only last one will get the label
				//replace ovtds NDC key with NDC9 uri so that fetched NDC9 subject can find target td
				tds[subj] = ovtds[subj];
			}
		}, this);
		var uris = Object.keys(tds);
		if(! uris.length) return;
		var query = "";
		if(nspfx) nspfx.forEach(function(pfx){query += "PREFIX " + pfx + ": <" + nspfx[pfx] + "> ";});
		query += "SELECT ?s ?o WHERE { " +
		"VALUES ?s {<" + uris.join("> <") + ">} " +
		qpat + "}" ;
		this.get_set_labels(query, tds, true, tdclass);
	},
	/**
	 * generalized fetch and add labels (query labels and add them to specified td elements)
	 * @param {String} query	SPARQL query to fetch labels
	 * @param {Object} tds	object that holds target tds to attach labels
	 * @param {Boolean} is_obj_label	true if it is for property values, else for property names
	 * @param {String} tdclass	optional class to set on each <td>
	 * @param {Function} postproc	optional extension function to proc after label fetch
	 */
	get_set_labels: function(query, tds, is_obj_label, tdclass, postproc){
		var that = this,
		binds,
		service = this.qh.set_service(),
		set_labels = function(newres){
			if(!(binds = that.qh.check_res(newres, "label"))) return false;
			var done = [], bind_notyet = {}, target_td;
			binds.forEach(function(bind){
				//some values have more than one labels (e.g.keyword:住居 rdfs:label "House", "Houses")
				if(done.includes(bind.s.value)) return;
				done.push(bind.s.value);
				if((target_td = tds[bind.s.value])) that.set_label_tds(bind, target_td, tdclass);
				else bind_notyet[bind.s.value] = bind;	//nested td not yet generated
			});
			if(is_obj_label && Object.keys(bind_notyet).length){
				//wait for generating nested table for additional resources
				setTimeout(function(){that.check_not_yet_labels(bind_notyet)}, 1000);
			}
			if(postproc) postproc(tds, that);
		},
		failed =function(newres){
			return that.qh.log_error_msg("label fetche failed", newres);
		};
		service.query(query, {success: set_labels, failure: failed});
	},
	/**
	 * set label element to tds (which already generated)
	 * @param {Object} bind	one binding from SPARQL query
	 * @param {Arry} target_td	array of <td> elements to set label
	 * @param {String} tdclass	optional class to set on <td>
	 */
	set_label_tds: function(bind, target_td, tdclass){
		var that = this,
		val = this.app.exlabel.set_label(bind);	//ラベル値処理をsnorqldefでカスタマイズできる。2024-04-15
		//now append label to the saved target_td here, instead of adding to main jsonres.bindings
		target_td.forEach(function(td){
			if(!td){
				console.warn("undefined td for", val, target_td);	//maybe failed to ovtds[].push(ovtd) where ovtd is an array
				return;
			}else if(that.td_label_done.includes(td)) return;	//avoid dup labels
			var tlc = td.lastChild;
			if(tlc && (tlc.tagName.toLowerCase() === "table")) return;	//no label if extra table exists2020-11-16
			//else if(tlc.getAttribute("data-localpart") === val) return;	//nolabel if localpart is the same as label
			else if(tlc.getAttribute("data-localpart")?.match(new RegExp("^" + val + "($| ?\\()"))) return;	//nolabel if localpart matches the top of the label
			/*
			var clabel = this.app.tools.set_wrapper_content(val);
			//if last child is a subtext, put this label before it (eg lang version link) 2022-05-14
			if(tlc.classList.contains("subtext")) td.insertBefore(clabel, tlc);
			else td.appendChild(clabel);
			if(tdclass) td.classList.add(tdclass);
			*/
			var clabel = this.set_one_td_label(td, tlc, val, tdclass);
			that.td_label_done.push(td);	//register <td> whose label already set
		}, this);
	},
	/**
	 * set one label for td. an extension point to handle the label 2025-08-18
	 * @param {DOMNode} td	the target td to attatch a label
	 * @param {DOMNode} tlc	td's last child
	 * @param {String} val	value of the label
	 * @param {String} tdclass	optional class to set on <td>
	 * @return {DOMNode}	the label element (attatched to td)
	 */
	set_one_td_label: function(td, tlc, val, tdclass){
		var clabel = this.app.tools.set_wrapper_content(val);
		//if last child is a subtext, put this label before it (eg lang version link) 2022-05-14
		if(tlc.classList.contains("subtext")) td.insertBefore(clabel, tlc);
		else td.appendChild(clabel);
		if(tdclass) td.classList.add(tdclass);
		return clabel;
	},
	/**
	 * check if tds (which were not ready on get_set_labels) generated and try set again
	 * @param {Object} bind_notyet	{URI: binding} object to hold pending binds
	 */
	check_not_yet_labels: function(bind_notyet){
		var target_td;
		for(var uri in bind_notyet){
			if((target_td = this.app.ovtds[uri])) this.set_label_tds(bind_notyet[uri], target_td);
			//else console.log("td for label of", uri, "not ready");
		}
	},
	
	/// from on_prop
	/**
	 * add a license badge, also test license uri is an individual (non conditional) policy, and add "ipd" class if true
	 * ライセンスURIバッヂを加え、さらに「単一ポリシー定義」であるかどうかを確認し、該当したら"ipd"クラスを設定する。
	 * @param {DOMNode} ovtd	<td> element that contains license uri node, to add a badge and "ipd" class
	 * @param {String} licenseuri	the license uri in question
	 */
	if_indiv_policy: function(ovtd, licenseuri){
		var that = this, binds,
		query = "PREFIX pds: <http://purl.org/net/ns/policy#>\n" +
		"PREFIX dct: <http://purl.org/dc/terms/>"+
		"select distinct ?ref ?ipd where {<" + licenseuri + "> dct:isVersionOf? ?ref .\n" +	//added distinct to avoid dup badges2021-01-22
		"?ref a pds:ReferencePolicy .\n" +
		"OPTIONAL{<" + licenseuri + "> a ?ipd . ?ipd rdfs:subClassOf pds:IndividualPolicyDefinition}}";
		this.qh.handler(null, query, function(res){
			if(!(binds = that.qh.check_res(res, "ipd results", licenseuri + " (license uri)"))) return false;
			binds.forEach(function(bind){
				if(bind.ipd) ovtd.classList.add("ipd");	//individual policy definition
				if(bind.ref) test_icon(bind.ref.value, ovtd);
			});
			return true;
		});
		function test_icon(reflicense, ovtd){
			var src = that.license_badge(reflicense, "s");
			if(src){
				var imgelt = Util.dom.element("img", "", {"src": src, "alt": ""});
				ovtd.appendChild(imgelt);
			}
		}
	},
	/**
	 * add a license badge icon for createve commons or rightsstatements.org after license uri
	 * @param {String} uri	a license uri
	 * @param {String} size	badge size (s|l)
	 */
	license_badge: function(uri, size){
		var m;
		if((m = uri.match(/^http:\/\/creativecommons.org\/(licenses|publicdomain)\/([^\/]+)/))){
			return "https://licensebuttons.net/" +
			((m[1]==="licenses") ? "l/" + m[2] + "/4" : "p/" + m[2] + "/1") + 
			".0/" + (size === "l" ? "88x31" : "80x15") + ".png";
		}else if(m = uri.match(/^http:\/\/rightsstatements.org\/vocab\/([^\/]+)/)){
			return "https://rightsstatements.org/files/buttons/" + m[1] + ".dark-white-interior.svg";
		}
		return null;
	},
	
	/**
	 * add a version link, e.g. english page, after main link. 2022-05-14
	 * @param {DOMNode} ovtd	<td> element that contains link url node, to add a version link
	 * @param {String} tgurl	the target url in question
	 */
	version_link: function(ovtd, tgurl){
		var that = this, binds,
		query = "PREFIX schema: <http://schema.org/>\n" +
		"select * where {<" + tgurl + "> schema:version ?vurl . ?vurl schema:inLanguage ?vlang . ?vlang schema:name ?langlabel . FILTER(lang(?langlabel)='en')}";
		this.qh.handler(null, query, function(res){
			if(!(binds = that.qh.check_res(res, "version results", tgurl + " (version uri)"))) return false;
			binds.forEach(function(bind){
				var linkelt = Util.dom.element("a", bind.langlabel.value + " version");
				linkelt.href = bind.vurl.value;
				linkelt.classList.add("dlink", "subtext");
				ovtd.appendChild(linkelt);
			});
			return true;
		});
	},
	//add readable property label before parent span (with definition from Snorqldef.prop_desc_label). called from both main display_result() and later_table() 2024-08-17
	prop_desc_label: function(target){
		if(!this.app.pdlabel) return;
		var descdef = this.app.pdlabel;
		for(var prop in descdef){
			var desc = descdef[prop],
			parr = prop.split("|");
			if(parr.length > 1){
				if(!parr[1].split(/;/).includes(this.app.current_type)) continue;
				prop = parr[0];
			}
			var tgspn = target.querySelectorAll("span[data-plabel=" + prop + "]");
			//console.log(prop, tgspn);
			for(var i=0,n=tgspn.length; i<n; i++){
				tgspn[i].setAttribute("data-pdesc", desc);
				//if(desc.length === 2) tgspn[i].classList.add("twochar");
			}
		}
	},
	////add readable property label via CSS rules. not very elegant, but need to be called only once. 2024-08-17
	prop_desc_label_css: function(){
		if(!this.app.pdlabel) return;
		var sto,
		desc = this.app.pdlabel,
		stitle = "property description";
		document.head.appendChild(Util.dom.element("style", "", {"title": stitle}));
		var sheets = document.styleSheets;
		for(var i=0, n=sheets.length; i<n; i++) if(sheets[i].title === stitle){
			sto = sheets[i]; break;
		}
		//since a:before inherits style of a, it's text color must be retained as a's color will be chaged
		var apsel = "a.prop[href]",
		aprop = document.querySelector(apsel),
		txtcolor = getComputedStyle(aprop).getPropertyValue("--tx-dlink") || "#0000ac";	//QName text color
		sto.insertRule(apsel + ":before {font-size: 1rem; color:" + txtcolor +";}", 0);
		//set style rules to add readable labels
		Object.keys(desc).forEach(function(prop){
			var selector = "a.prop[href$=" + prop + "]";
			//set original property name small gray
			sto.insertRule(selector + " {font-size: 12px; color: gray;}", sto.cssRules.length);
			//put description before original. fallback color is for the standard style sheet
			sto.insertRule(selector + ":before {content: '" + desc[prop] + " '}", sto.cssRules.length);
		});
	},
	
	////@@ search inbound link
	/**
	 * add object-subject-property table where subject is current target uri
	 * i.e. with current uri as object(o), get resources(s) that have relation(p) 2019-02-11
	 * Describe対象のURIを目的語とするデータを探す。作者、場所などの情報表示時に使える。
	 * @param {DOMNode} div	element to add search result table
	 * @param {DOMNode} msgarea	element to show progression message
	 * @param {Boolean} as_creator	true if current uri to be treated as a creator
	 * @param {Object} opts	{query: query_string, msg: caption message string} for called from as_access_provider
	 */
	osp: function(div, msgarea, as_creator, opts){
		if(!opts){
			opts = this.prepare_osp_query(this.uris.tgrsrc, as_creator);
			opts.job_label = "related data";	//null for as_access_provider so as not to show empty res message at check_res
		}
		var tgname, msg, that = this;
		//msgarea.osp_done = true;
		if(!opts.query) return false;	//no further query if tguri is a variable. 2021-05-08
		if(msgarea){
			msgarea.osp_done = true;
			msgarea.innerText = "asking ... ";
			msgarea.className = "busy";
		}
		this.qh.handler(null, opts.query, function(json){
			if(!that.qh.check_res(json, opts.job_label, "", msgarea)){
				msgarea.innerText = "";
				msgarea.className = "";
				if(json.head && json.head.msg) console.warn(json.head.msg);
				return false;
			}
			if(as_creator){
				tgname = that.uris.tgrsrc.replace(/^.*\/([^\/]+)\/([^\/]+)$/, "$1:$2");
				msg = [tgname + "が寄与者もしくはトピックであるリソース:", "Resources that " + tgname +" is a contributor or a topic of:"];
			}else if(opts.msg){
				msg = opts.msg;
				Util.current_query = opts.query;	//w/o this set, query is describe <tguri>, i.e. not treated as count query
			}else{
				var tguq = that.sq_formatter._toQName(that.uris.tgrsrc, null, true);	//use qname if possible 2024-12-01
				tgname = tguq.qname || "<" +  Util.str.trim(that.uris.tgrsrc, 80, [50, 20]) + ">";
				msg = [tgname + " に関連するリソース:", "Resources that relate to " + tgname +":"];
			}
			if(!msgarea && opts.post_append_to){
				//to handle additional query 2024-10-08 (see yma postscript)
				msgarea = Util.dom.element("span");
				opts.post_append_to.appendChild(msgarea);
			}
			//if message includes html tags, set opts.msg_as_html tot ture 2024-12-01
			if(opts.msg_as_html) msgarea.innerHTML = msg[Util.langidx];
			else msgarea.innerText = msg[Util.langidx];
			var stf = new SPARQLSelectTableFormatter(json, that.ns, that.snql);
			if(opts.th_map) stf.th_map = opts.th_map;	//add readable label 2024-11-16
			stf.toDOM(div, true);
			msgarea.className = "";
			if(tgname) Util.example.update_qtarea(opts.query);
			else if(opts.tblclass) stf.table.classList.add(opts.tblclass);
			return true;
		});
		//msgarea.osp_done = true;
		
	},
	/**
	 * setup default osp query, and optional thead map for readable labels. override if necessary
	 * @param {String} tguri	target URI to find related resource
	 * @param {Boolean} as_creator	true if treat tguri as a creator identifier (eg find schema:creator etc)
	 * @return {Object}	{"query":generated query, "th_map": null}
	 */
	prepare_osp_query: function(tguri, as_creator){
		var query = !tguri ? "" :	//tguri is empty if query is a type of DESCIBE ?var WHERE
		(as_creator ?
		"SELECT ?s ?label ?image WHERE {\n" +
		"\t?s rdfs:label ?label ;\n" +
			"\t\t(schema:creator|schema:contributor) <" + tguri + ">\n" +
		"\tOPTIONAL {?s schema:image ?image}\n} LIMIT 500"
		:
		"SELECT DISTINCT ?s ?label ?p ?p2 ?image WHERE {\n" +
		"\t{?s ?p <" + tguri + ">  FILTER(isIRI(?s))} UNION\n" +
		"\t{?s ?p ?o . ?o ?p2 <" + tguri + "> FILTER(isBLANK(?o))\n" +
			"\t\tMINUS {?s ?p3 <" + tguri + ">}\n\t}\n" +
		"\tOPTIONAL {?s rdfs:label ?label}\n" +
		"\tOPTIONAL {?s <http://schema.org/image> ?image}\n} LIMIT 500");
		return {"query": query, "th_map": null};	//see sq_formatter._createTableHeader for th_map
	},
	/**
	 * prepare a pseudolink button to trigger osp search
	 * @param {DOMNode} div	element node that has the description table
	 */
	set_osp_btn: function(div){
		var that = this,
		cdiv = Util.dom.element("div"),	//additional info division
		btn = Util.dom.element("span"),
		qrel = location.search.match(/qrel=([^&]+)/);	//provide qrel url=contributor param to display contributing items
		
		if(this.app.exserv) cdiv.appendChild(this.graphdraw_form());	//2020-03-24, changed position 2021-03-01
		cdiv.appendChild(btn);
		cdiv.className = "osp";
		btn.osp_done = false;	//to be set true in osp()
		if(qrel){
			//excecute immediately if qrel instruction presents. 2021-01-19
			this.osp(cdiv, btn, (qrel[1] === "contributor"));
		}else{
			btn.innerText = this.osp_msg[Util.langidx];
			btn.addEventListener("click", function(ev){
				if(!btn.osp_done) that.osp(cdiv, btn);	//fetch only once.
			}, false);
			btn.className = "pseudolink";
		}
		div.appendChild(cdiv);
	},
	//osp_btnに表示する日英メッセージ。上書きしてよい
	osp_msg: ["このURIに関連するリソースを調べる", "get resources that relate to this URI"],
	
	
	///@@ more additional info via query (experimental). multilang labels are built-in and default lang is fixed to Japanese. 関連検索のテスト
	/**
	 * add similar title search icon 2020-03-28
	 * @param {String} itemtype	rdf:type of the item to limit search scope
	 */
	title_more_search: function(itemtype){
		if(!this.app.title) return;
		var tip = [["型が", "で、タイトルが", "を含む", "同じである", "アイテムを探す"],
			["find items of type ", " with ", "similar", "the same", " title"]][this.langidx],
		ancelt = Util.dom.element("a", "🔍"),	//📚
		ocpat = {"o": "\\[〔《［「＜（", "c": " ：　\\/\\]〕》］」＞）"},	//delimiting open/close pattern
		bifpat = new RegExp("^[" + ocpat.o + "]?([^a-z\\.\\-"+ ocpat.o + ocpat.c + "]+)[" + ocpat.c + "]"),
		titleelt = document.querySelector("tbody.label td"),	//:nth-child(2) for value cell
		//constructs of query
		query = "SELECT DISTINCT ?s ?title (sample(?who) as ?who) (sample(?publisher) as ?publisher) ?when",
		tcond = "?s rdfs:label ?title",	//title condition
		acond = "a",	//type condition (may be appended by /subClassOf*)
		bindcond = "BIND(\"" + this.app.title + "\" as ?title) ",	//exact match, bind to get title as a result var
		optcond = "\n\tOPTIONAL {?s (schema:creator|schema:contributor)/rdfs:label ?who}\n\tOPTIONAL {?s schema:publisher/rdfs:label ?publisher}\n\tOPTIONAL {?s schema:datePublished ?when}",
		imgcond = false,	//whether to obtain schema:image
		titlekwd = this.app.title,	//title or keyword (sub part) for bif:contains
		maxbiflen = 12,
		filtercond = tcond +" FILTER ",
		filtcloser = "\")";
		if(this.app.is_virtuoso){
			//bif full text match if virtuoso
			filtercond += "bif:contains(?title,\"'";
			filtcloser = "'" + filtcloser;
		}else{
			//regex search otherwise. can be "contains"
			filtercond += "regex(?title, \"";
		}
		//query modifiers based on item type (Japan Search classes)
		if(itemtype.match(/^(絵画|版画|素描|水彩)/)){
			acond += "/rdfs:subClassOf?";
			itemtype = "絵画";
			imgcond = true;
		}else if(itemtype.match(/^(写真|絵画等)/)){
			imgcond = true;
		}
		if(this.app.title.match(bifpat)){
			//title/label has sub parts
			if(RegExp.$1.length > maxbiflen * 2) filtercond = "";	//wont use long sub part for bif:contains
			else{
				filtercond += RegExp.$1 + filtcloser;
				titlekwd = RegExp.$1;
			}
		}else if(this.app.title.length <= maxbiflen){
			//if title has no sub parts but short enough for full text search
			filtercond += this.app.title + filtcloser;
		}else filtercond = "";
		if(imgcond){
			query += " ?image";
			optcond += "\n\tOPTIONAL {?s schema:image ?image}";
		}
		//build a query
		query += " WHERE{\n\t?s "+ acond + " type:" + itemtype +" .\n\t" + (filtercond || bindcond + tcond) +
		optcond + "\n} ORDER BY ?title ?when LIMIT 500";
		ancelt.setAttribute("href", "?query=" + encodeURIComponent(query));
		ancelt.setAttribute("title", tip[0] + '"' + itemtype + '"' + tip[1] + 
			(filtercond ? (this.langidx ? "" : '"' + titlekwd + '"') + tip[2] : tip[3]) + tip[4]);
		ancelt.classList.add("finder");
		titleelt.appendChild(ancelt);
	},
	/**
	 * image search - override for specific image search API
	 * @param {DOMNode} pelt	parent element to add icon
	 * @param {DOMNode} figelt	figure element that contains primimage
	 */
	img_search: function(pelt, figelt){
		//generic stub - override for endpoint-specific image search
	},
	/**
	 * add an icon image (as HTML tag) if available
	 * @param {String} imgid	image prop defined in this.img object
	 * @return {String}	HTML <img> tag
	 */
	img_elt_tag: function(imgid){
		return this.app.img ? "<img src=\"" + this.app.relpath + this.app.img[imgid] + "\" alt=\"\"/>" : "";
	},
	//utilities for image/nextdl search or other finder parts
	fndr_util: {
		/**
		 * prepare anchor on the parent td element
		 * @param {DOMNode} ancelt	anchor element (usually <a>)
		 * @param {DOMNode} pelt	parent element to add the anchor
		 * @param {String} tip	tool tip text
		 * @param {String} emoji	Emoji Unicode character used as pseudo icon
		 */
		prepare_anchor: function(ancelt, pelt, tip, emoji){
			ancelt.classList.add("finder");
			pelt.appendChild(ancelt);
			ancelt.innerText = emoji || "🎨";
			ancelt.setAttribute("title", tip);
			pelt.style.position = "relative";
		},
		/**
		 * prepare popup finder sub-window parts
		 * @param {DOMNode} ancelt	anchor element (usually <a>)
		 * @param {String} caption	caption of the popup
		 * @return {Object}	{"finder": finderwindow, "fbox": flexbox, "capt": caption}
		 */
		prepare_parts: function(ancelt, caption){
			var finder = Util.dom.element("div", "", {"class": "finder"}),
			capt = Util.dom.element("p"),
			fbox = Util.dom.element("div", "", {"class": "fbox"}), 
			closer = Util.dom.element("span", "×", {"class": "closer"});
			capt.innerHTML = caption;
			finder.appendChild(capt);
			finder.appendChild(fbox);
			finder.appendChild(closer);
			ancelt.addEventListener("click", function(ev){
				if(finder.classList.contains("show")) finder.classList.remove("show");
				else finder.classList.add("show");
				ev.preventDefault();
			});
			document.body.addEventListener("click", function(ev){
				if(ev.target === ancelt || (ev.path || ev.composedPath()).includes(finder)) return;
				else if(finder.classList.contains("show")) finder.classList.remove("show");
			});
			closer.addEventListener("click", function(){
				finder.classList.remove("show");
			});
			return {"finder": finder, "fbox": fbox, "capt": capt};
		},
		/**
		 * set one image box on the popup sub-window
		 * @param {Object} parts	finder parts object set by prepare_parts
		 * @param {String} link	item uri of the image
		 * @param {String} imgsrc	image url
		 * @param {String} title	title of the item
		 */
		set_ibox: function(parts, link, imgsrc, title){
			var ibox = Util.dom.element("span"),
			img = Util.dom.element("img", "", {"alt": ""}),
			imganc = Util.dom.element("a", "", {"href": link});
			//in case array of thumbnails e.g. colbase: 2021-09-24
			img.src = (imgsrc instanceof Array) ? imgsrc[0] : imgsrc;
			Util.img.on_event(img, {w:50});
			imganc.appendChild(img);
			if(title) imganc.title = title;
			ibox.appendChild(imganc);
			parts.fbox.appendChild(ibox);
		}
	},
	
	
	
	//have fun!
	graphdraw_form: function(){
		var that = this,
		f = Util.dom.element("form", null, {"action": this.app.exserv + "graph-draw", "method": "POST"}),
		trigger = Util.dom.element("span", "🕸", {"class": "strigger", "title": "draw graph"}),
		gddfld = Util.dom.element("input", null, {"type": "hidden", "name": "jsonobj", "value": ""});
		f.appendChild(trigger);
		f.appendChild(gddfld);
		trigger.onclick = function(){
			var jobj = Object.assign({}, that.app.rdfjson);
			if(that.app.saved.rdfjson.length) that.app.saved.rdfjson.forEach(function(sj){
				for(var key in sj) jobj[key] = sj[key];
			});
			f.jsonobj.value = JSON.stringify(jobj);
			f.submit();
		};
		return f;
	}
};

//@@ ///External Resource finder.  Moved to independent class 2020-06-27
/**
 * more info for LOD values. 外部LODにクエリを送り、別テーブルに結果を表示する。
 * @param {object} jrdf	parent object
 * @param {object} snqdef_map	additional mapping defined in Snorqldef.askex
 */
var AskExternal = function(jrdf, snqdef_map){
	this.app = jrdf;	//calling JsonRDFFormatter instance
	this.qh = jrdf.qh;	//GnrQueryHandler instance prepared by parent
	this.tgsdiv = null;	//target sub div element to append proc results. set in proc()
	this.snql = jrdf.snql;	//shortcut for snorql instance
	this.tguri = jrdf.uris.tgrsrc;	//shortcut for current target uri
	this.wdp = {"base":"http://www.wikidata.org/prop/"};
	this.wdp.dt = this.wdp.base + "direct";
	this.json = jrdf.json;	//json tools
	//rights statement types
	this.rstypes = ["License", "IndividualPolicyStatement", "ReferencePolicy", "RightsStatement", "AboutPage"];
	//mapping of target uri pattern -> processing function. more mapping can be added via Snorqldef
	//処理URIパターン→AskExProc関数マッピング。Snorqldefによる追加定義可能
	this.pat2proc = {
		"http://www.wikidata.org/entity/": AskExProc.ask_wikidata,
		"http://(ja.)?dbpedia.org/resource/":  AskExProc.ask_dbpedia,
		"http://viaf.org/viaf/": AskExProc.ask_viaf,
		"http://id.loc.gov/authorities/names/": AskExProc.ask_lcnames,
	};
	//extra nspfx to uri mapping. driver will pass array of pfx's to add to snorql.more_ns for result table qname. 
	this.exns = {
		"dbp-owl": "http://dbpedia.org/ontology/",
		"dbp-propj": "http://ja.dbpedia.org/property/",
		"dbp-prop": "http://dbpedia.org/property/",
		"wdt": this.wdp.dt + "/",
		"wdtn": this.wdp.base + "direct-normalized/",
		"prov": "http://www.w3.org/ns/prov#",
		"wgs84": "http://www.w3.org/2003/01/geo/wgs84_pos#",
		"mads": "http://www.loc.gov/mads/rdf/v1#",
		"locid": "http://id.loc.gov/vocabulary/identifiers/",
		"recinfo": "http://id.loc.gov/ontologies/RecordInfo#",
		"bflc": "http://id.loc.gov/ontologies/bflc/",
		"chgset": "http://purl.org/vocab/changeset/schema#",
	};
	if(snqdef_map){
		//Snorqldef.askex can define more LOD proc mapping
		for(var keypat in snqdef_map.pat2proc) this.pat2proc[keypat] = snqdef_map.pat2proc[keypat];
		//additionally nspfx mapping can be added to this.exns
		var morens = snqdef_map.exns;
		if(morens) for(var pfx in morens) this.exns[pfx] = morens[pfx];
	}
	
};

//AskExternal functions
AskExternal.prototype ={
	/**
	 * ask external endpoint to add more info for LOD values about current target uri
	 * @param {DOMNode} div	<div> element to append resulting information table
	 * @param {Object} proc	optional AskExProc function if selected by calling method
	 * @param {Array} marr	optional matched array of uri regx pattern
	 * @return {Boolean}	true if uri pattern is matched and subdiv generated
	 */
	proc: function(div, proc, marr){
		if(this.app.is_home_uri === true || this.app.is_bot){
			//added this.app.is_bot condition 2021-09-24
			return false;
		}else if(typeof(this.app.is_home_uri) === "string"){
			//is_home_uri is given function name if already proc'd here
			console.log(this.app.is_home_uri, div);
			return false;
		}
		var //marr,	//matched array of patkey regex match
		subdiv = Util.dom.element("div");	//div element to append resulting table and/or processing message
		this.tgsdiv = subdiv;	//target subdiv
		//this.pat2proc is defined in constructor
		if(proc){
			//postscript()を上書きして先に呼び出し関数を決めている場合は直接実行する
			if(do_proc(proc, this, subdiv, marr)) return true;
			
		}else for(var patkey in this.pat2proc) if((marr = this.tguri.match(new RegExp("^" + patkey)))){
			//patkey is a uri pattern, this.pat2proc[patkey] is a function to be excuted for corresponding key
			if(do_proc(this.pat2proc[patkey], this, subdiv, marr)) return true;
		}
		if(this.app.rdfjson){
			if(AskExProc.ask_license_def(this, subdiv)) return add_subdiv(subdiv);
		}
		return false;
		
		//AskExProc関数の実行を分離2025-08-31
		function do_proc(mp, that, subdiv, marr){
			//marrが必要なのはdbpediaの(ja.)?の確認のみ
			if(mp(that, marr)){
				that.app.is_home_uri = mp.name;	//actucally, it has name property (its prototype has a constructor of a function)
				return add_subdiv(subdiv);
			}else return false;
		}
		function add_subdiv(subdiv){
			div.appendChild(subdiv);
			return true;
		}
	},
	
	
	////@@ processing methods called from AskExProc ///////////////////
	
	/**
	 * common handler to ask more query and append the resulting table.
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Array} nsmap	list of nspfx to add to this.snql.more_ns from this.exns
	 * @param {String} query	query to get the information
	 * @param {String} endpoint	optional endpoint URI when asking to external store
	 * @param {String} accept	optional accept parameter
	 * @param {Boolean} as_virtuoso	true if force to use virtuoso preamble
	 * @return {Boolean}	always true
	 */
	query_and_proc: function(siglabel, nsmap, query, endpoint, accept, as_virtuoso){
		var that = this, service;
		if(typeof endpoint === "string"){
			//use external endpoint
			service = new SPARQL.Service(endpoint);
			service.setMethod("GET");
			service.setRequestHeader("Accept", accept || "application/sparql-results+json,*/*");
			if(as_virtuoso === false) service.__ldb = {"uparam": "format=json"};	//added to handle non 'output=json' type endpoint. See SPARQL.Query.queryParameters in sparql.js 2021-10-19
			this.notice_proc_external(siglabel);
		}else{
			//query on current endpoint
			service = this.qh.set_service();
			if(endpoint === true) this.notice_proc_external(siglabel);
		}
		if(nsmap) this.add_nsmap(nsmap);
		//if(as_virtuoso) this.app.is_virtuoso = true;	//change setting, assuming no more request is needed for base endpoint
		if(typeof(as_virtuoso)==="boolean") this.app.is_virtuoso = as_virtuoso;	//change setting, assuming no more request is needed for base endpoint

		this.app.qh.handler(service, query, function(json){
			var cres, res;
			if(!(cres = that.qh.check_res(json, "results from " + siglabel, "", that.subdiv, true))) return that.notice_nores(siglabel);
			if(cres[0] === "rdfjson") res = json;
			else res = that.json.any2RDFJson(json);
			/*
			else if(json.head.vars.includes("subject")) res = that.app.wdToRDFJson(json);
			else if(json.head.vars.includes("Subject")) res = that.app.wdToRDFJson(json, true);
			else res = that.app.toRDFJson(json);
			*/
			//console.log(query, json, res);
			that.proc_set_newrdfdiv(res, siglabel, endpoint ? true : false);
		});
		return true;
	},
	/**
	 * general method to use rdf distiller and process resulting rdf/json or nt
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Array} nsmap	list of nspfx to add to this.snql.more_ns from this.exns
	 * @param {Boolean} tguri_only	true if want to process target (this.tguri) equv uri in result RDF/JSON
	 * @param {String} trim_ext	file extension part to be trimed from target uri
	 * @return {Boolean}	always true
	 */
	distill_and_proc: function(siglabel, nsmap, tguri_only, trim_ext, xurl, optparam){
		this.prepare_proc(siglabel, nsmap);
		var restype = "json",	//json|text if use N-Triples
		//＠＠VIAF臨時対応2025-01-30
		disturi = this.prep_distiller_uri(xurl || this.tguri, restype)+(optparam ? "&"+optparam : "");
		this.fetch_and_proc_rdf(disturi, restype, siglabel, tguri_only, trim_ext);
		return true;
	},
	/**
	 * general method to get N-Triples or RDF/JSON, and process the result (extended getnt_and_proc 2021-11-11)
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Array} nsmap	list of nspfx to add to this.snql.more_ns from this.exns
	 * @param {String} restype	response type of request: text for N-Triples, json for RDF/JSON
	 * @param {Boolean} tguri_only	true if want to process target (this.tguri) equv uri in result RDF/JSON
	 * @param {String} trim_ext	file extension part to be trimed from target uri, and "+.." if add ext first to fetch
	 * @param {Boolean} use_https	true if want to request target (this.tguri) with https when actual uri is http
	 * @return {Boolean}	always true
	 */
	get_and_proc: function(siglabel, nsmap, restype, tguri_only, trim_ext, use_https){
		this.prepare_proc(siglabel, nsmap);
		var uri = this.tguri;
		if(trim_ext && trim_ext.substr(0,1)==="+"){
			//begin the extension with "+" if it needed to fetch specific type, eg. +?out=rdf/json for hutime; 2021-11-11
			trim_ext = trim_ext.substr(1);	//then fixt the extension to normal trim_ext
			uri += trim_ext;	//and append the extension to the request uri
		}
		if(use_https) uri = Util.uri.https_proxy() + uri;
		this.fetch_and_proc_rdf(uri, restype, siglabel, tguri_only, trim_ext);
		return true;
	},
	/**
	 * general method to get N-Triples, convert to rdf/json, and process the result
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Array} nsmap	list of nspfx to add to this.snql.more_ns from this.exns
	 * @param {Boolean} tguri_only	true if want to process target (this.tguri) equv uri in result RDF/JSON
	 * @param {String} trim_ext	file extension part to be trimed from target uri
	 * @return {Boolean}	always true
	 */
	getnt_and_proc: function(siglabel, nsmap, tguri_only, trim_ext){
		return this.get_and_proc(siglabel, nsmap, "text", tguri_only, trim_ext);
		//this.prepare_proc(siglabel, nsmap);
		//this.fetch_and_proc_rdf(this.tguri, "text", siglabel, tguri_only, trim_ext);
		//return true;
	},
	
	////@@ real workers used by processing methods ///////////////////
	
	/**
	 * request RDF/JSON or N-Triples and process the result
	 * @param {String} uri	request URI that returns RDF/JSON or N-Triples
	 * @param {String} restype	response type of request: text for N-Triples, json for RDF/JSON
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Boolean} tguri_only	true if want to process target (this.tguri) equv uri in result RDF/JSON
	 * @param {String} trim_ext	file extension part to be trimed from target uri
	 */
	fetch_and_proc_rdf: function(uri, restype, siglabel, tguri_only, trim_ext){
		var that = this;
		Util.xhr.get(uri, function(res){
			if(!res) return that.notice_nores(siglabel) ;//failed to get rjson via distiller, for maybe no https proxy
			var myrdf = {},
			rjson = restype ==="text" ? Util.ntparser(res) : res,
			//trim file extension that is not part of the target uri
			tguri = that.tguri.replace(/\.(rdf|xml|json(ld)?|ttl|nt)$/, "");
			if(trim_ext) tguri = tguri.replace(new RegExp(trim_ext.replace("?", "\\?") + "$"), "");	//eg. .madsrdf for lcnames
			//in case that the target URI is https while fetched RDF's URI is http
			//if(!rjson[tguri] && tguri.match(/^https/)) tguri = tguri.replace(/^https/, "http");
			if(!rjson[tguri]){
				if(tguri.match(/^https/)) tguri = tguri.replace(/^https/, "http");
				else{
					//if target returns different URI (eg redirected) try to use the first one. eg HuTime 2021-11-11
					var keys = Object.keys(rjson);
					//if(keys.length === 1) rjson[tguri] = rjson[keys[0]];
					if(keys.length === 1){
						//retain the returned URI as sameAs
						rjson[tguri] = rjson[keys[0]];
						rjson[tguri][that.app.ns.owl + "sameAs"] = [{"value": keys[0], "type": "uri"}];
						delete(rjson[keys[0]]);
					}
				}
			}
			//select the rdf object of target uri. e.g. VIAF also returns rdf from participating libraries
			myrdf[tguri] = rjson[tguri];
			if(!tguri_only) for(var uri in rjson){
				if(uri === tguri) continue;
				myrdf[uri] = rjson[uri];
			}
			that.proc_set_newrdfdiv(myrdf, siglabel, true);
		}, function(status, mes, xreq){
			//console.log(xreq);
			that.notice_nores(siglabel, "failed to get description from ");
		}, restype);
	},
	/**
	 * processes the result rdfjson and append new table to the parent subdiv
	 * @param {Object} newrdf	RDF/JSON description of the target
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Boolean} has_external	non null if the result was obtained from external endpoint
	 */
	proc_set_newrdfdiv: function(newrdf, siglabel, has_external){
		//be careful! rdfjson is replaced
		this.app.saved.rdfjson.push(this.app.rdfjson);
		//console.log(json);
		//wikidata returns normal results
		this.app.rdfjson = newrdf;
		this.app.uris.proced = [];
		//var newdiv = this.app.format();
		this.app.format(this.tgsdiv);	//directly add a table to the parent div
		if(has_external){
			//remove processing message <p> which was set only for external query
			this.tgsdiv.removeChild(this.tgsdiv.firstChild);
			//now this.tgsdiv.firstChild is the generatd table
			if(this.tgsdiv.hasChildNodes())
			this.tgsdiv.firstChild.firstChild.innerText += " (Description from " + siglabel + ")";	//update table caption
		}
	},
	
	////@@ misc methods ///////////////////
	/**
	 * get distiller uri to have RDF/JSON or N-Triples instead of serialized rdf
	 * @param {String} uri	target URI that returns RDF neither in RDF/JSON nor SPARQL result JSON
	 * @param {String} restype	response type of request: text for N-Triples, json for RDF/JSON
	 * @return {String}	distiller_uri
	 */
	prep_distiller_uri: function(uri, restype){
		return (restype === "text" ?
			//"https://rdf-translator.appspot.com/convert/detect/nt/" :
			Util.uri.ntconverter() :
			//Util.uri.https_proxy() + "http://rdf.greggkellogg.net/distiller?command=serialize&output_format=rj&raw&url="
			Util.uri.distiller.get + "url="
		) + encodeURIComponent(uri);
	},
	/**
	 * common preparation
	 * @param {String} siglabel	a signature label to show processing info
	 * @param {Array} nsmap	list of nspfx to add to this.snql.more_ns from this.exns
	 */
	prepare_proc: function(siglabel, nsmap){
		this.notice_proc_external(siglabel);
		if(nsmap) this.add_nsmap(nsmap);
	},
	/**
	 * processing notifier
	 * @param {String} siglabel	a signature label to show processing info
	 */
	notice_proc_external: function(siglabel){
		this.tgsdiv.innerHTML = "<p>asking to " + siglabel + " ... " + this.app.addex.img_elt_tag("spinner") + "</p>";
	},
	/**
	 * no-result notifier
	 * @param {String} siglabel	a signature label to show processing info
	 */
	notice_nores: function(siglabel, msg){
		if(this.tgsdiv.firstChild)
		this.tgsdiv.firstChild.innerText = "(" + (msg || "no description from ") + siglabel +")";
		return false;
	},
	/**
	 * add nspfx mapping to more_ns so that properties can be displayed as qname
	 * @param {Array} nsmap	list of ns pfxs taken from this.exns keys
	 */
	add_nsmap: function(nsmap){
		nsmap.forEach(function(key){
			this.snql.more_ns[key] = this.exns[key];
		}, this);
	}
};

////@@ query drivers for each LOD ///////////////////
//driver procedures are defined here separately from AskExternal so that it's possible to extend in Snorqldef.askex_map
var AskExProc = {
	//a driver proc is called from AskExternal.proc, according to AskExternal.pat2proc key (URI pattern)
	//1st argument is always the calling AskExternal instance, and optional 2nd arg is matched array of the uri pattern
	//ここに含まれないLODを取得するには、Snorqldef.askex_mapに{uripattern : function()}の形で処理を追加定義できる。functionには第1引数としてAskExternalが渡されるので、それを使ってsnorql_ldbの機能を利用できる。uripatternに後方参照()があれば、第2引数で参照できる。
	//see bellow for general example to get appropriate description from external target uri (current described uri)
	/////
	//★if the target uri returns RDF representation, use distill_and_proc() to get RDF/JSON from any syntax
	/**
	 * add more info for VIAF resources
	 * @param {Object} aex	calling AskExternal instance
	 * @return {Boolean}	always true
	 */
	ask_viaf: function(aex){
		//＠＠VIAF臨時対応2025-01-30
		return aex.distill_and_proc("VIAF", ["dbp-owl","dbp-propj"], true, null, aex.tguri.replace(/^http:/, "https:"), "rt=jsonld");
	},
	//★if the target uri description is provided through SPARQL endpoint, use query_and_proc()
	/**
	 * add more info for e-stat sac code
	 * @param {Object} aex	calling AskExternal instance
	 * @return {Boolean}	always true
	 */
	//★if the uri pattern contains () reference, matched array is provided through 2nd argument
	/**
	 * add more info for DBpedia resources
	 * @param {Object} aex	calling AskExternal instance
	 * @param {Array} marr	matched array of the uri pattern
	 * @return {Boolean}	always true
	 */
	ask_dbpedia: function(aex, marr){
		var lang = marr[1],
		query = "select ?s ?p ?o where{bind(<" + aex.tguri + "> as ?s) ?s ?p ?o" + (lang ? "":
		" . filter(isURI(?o) || (isLiteral(?o) && (!lang(?o) || lang(?o)=\"ja\" || lang(?o)=\"en\")))") + "}",
		prx = Util.uri.https_proxy(),
		endpoint = lang ? prx + "http://" + lang + "dbpedia.org/sparql" : "https://dbpedia-live.openlinksw.com/sparql";
		//https://dbpedia.org/sparql has some problems with bind
		//dbpedia-j does not accept https request
		return aex.query_and_proc("DBpedia", ["dbp-owl", "dbp-propj", "dbp-prop", "prov", "wgs84"], query, endpoint);
	},
	
	/**
	 * add more info for NDLA resources
	 * @param {Object} aex	calling AskExternal instance
	 * @return {Boolean}	always true
	 */
	/**
	 * add more info for Wikdata resources w/ prop labels
	 * @param {Object} aex	calling AskExternal instance
	 * @return {Boolean}	always true
	 */
	ask_wikidata: function(aex){
		var query = "CONSTRUCT{\n" +
			//Wikidata resource property values
			"\t<" + aex.tguri + "> ?p ?o ; rdfs:label ?slabel ; schema:description ?desc .\n" +
			"\t\t?o rdfs:label ?olabel.\n" +
			//extra triples to represent property labels -> handled by set_object_tdval
			"\t<" + aex.app.xplabeluri + "> ?p ?plabel .\n" +
		"} WHERE {\n\t{\n" +
			"\t<" + aex.tguri + "> ?p ?o .\n" +
			"\tFILTER(strstarts(str(?p), \"" + aex.wdp.dt + "\"))\n" +
			"\tBIND(IRI(replace(str(?p), \"" + aex.wdp.dt + ".*?/\", \"http://www.wikidata.org/entity/\")) as ?pent)\n" +
			"\t?pent rdfs:label ?plabel . FILTER(lang(?plabel)=\"ja\")\n" +
			"\tOPTIONAL {\n\t\tFILTER(isIRI(?o))\n\t\t?o rdfs:label ?olabel . FILTER(lang(?olabel)=\"ja\")\n\t}\n\t} UNION " +
			"{\n\t\t<" + aex.tguri + "> schema:description ?desc ; rdfs:label ?slabel .\n" +
			"\t\tFILTER(lang(?desc)=\"ja\")\n\t\tFILTER(lang(?slabel)=\"ja\" || lang(?slabel)=\"en\")\n" +
		"\t}\n}\n";
		//aex.app.props.thumb = aex.exns.wdt + "P18";
		return aex.query_and_proc("Wikidata", ["wdt", "wdtn"], query, "https://query.wikidata.org/sparql");
	},
	/**
	 * add more info for LoC resources
	 * @param {Object} aex	calling AskExternal instance
	 * @return {Boolean}	always true
	 */
	ask_lcnames: function(aex){
		aex.distill_and_proc("Library of Congress", ["mads","locid", "recinfo", "bflc", "chgset"], false);
		return true;
	},
	/**
	 * generic (version independent) lisence description
	 * @param {Object} aex	calling AskExternal instance
	 * @return {Boolean}	true if target license has generic license
	 */
	ask_license_def: function(aex){
		var defv,
		tgrs = aex.app.rdfjson[aex.tguri];
		//defuri = aex.app.rdfjson[aex.tguri][aex.app.snql.more_ns.dct + "isVersionOf"][0].value;
		//only for license description
		if(!aex.rstypes.includes(aex.app.rdftype)){
			if(!["WebPage"].includes(aex.app.rdftype)) return false;
			defv = tgrs[aex.app.ns.rdfs + "seeAlso"];
		}else{
			var dct = aex.snql.more_ns.dct,
			skos = aex.app.ns.skos;
			defv = tgrs[aex.app.ns.owl + "sameAs"] || tgrs[dct + "isReplacedBy"] || tgrs[dct + "isVersionOf"] || tgrs[skos + "exactMatch"] || tgrs[skos + "closeMatch"] || tgrs[skos + "relatedMatch"];
		}
		if(!defv) return false;
		
		var defuri = [];
		defv.forEach(function(v){defuri.push("<" + v.value +">");});
		//if it has owl:sameAs, dct:isReplacedBy or dct:isVersionOf
		var query = "select ?s ?p ?o where{values ?s {" + defuri.join(" ") +"} ?s ?p ?o}";
		return aex.query_and_proc("License", null, query);
	},
	
	//see Snorqldef.askex for more rdf resolvers
};

/**
 * Generic Query Handler
 * @param {object} jrdf	parent object
 */
var GnrQueryHandler = function(jrdf){
	this.app = jrdf;	//calling JsonRDFFormatter instance
	this.service = null;	//SPARQL.Service object
	this.endpoint = jrdf.snql._endpoint;	//current endpoint
	this.logs = [];	//internal array to save warning quietly
};
//GnrQueryHandler functions
GnrQueryHandler.prototype = {
	/**
	 * prepare SPARQL.Service instance
	 * @param {String} method	query http method
	 * @return {Object}	SPARQL.Service
	 */
	set_service: function(method){
		if(!this.service){
			this.service = new SPARQL.Service(this.endpoint);
			this.service.setMethod(method || "GET");
			this.service.setRequestHeader("Accept", "application/sparql-results+json,*/*");
			this.service.setOutput("json");
			//register common prefixes so Fuseki (and other non-Virtuoso endpoints) can resolve them
			var ns = this.app.snql._namespaces;
			for(var pfx in ns) this.service.setPrefix(pfx, ns[pfx]);
		}
		return this.service;
	},
	/**
	 * generic query handler
	 * @param {Object} service	SPARQL endpoint service
	 * @param {String} query	SPARQL query
	 * @param {function} success_fnc	function to excute when success. usually include that.qh.check_res()
	 * @param {DOMNode} msgarea	optional element to display message
	 */
	handler: function(service, query, success_fnc, msgarea){
		var that = this;
		this.last_query = query;
		if(!service) service = this.set_service();
		if(query.match(/^describe/i)) query = Util.queries.preamble(query, "DESCRIBE", this.app.is_virtuoso);
		service.query(query, {
			"success": success_fnc,
			"failure": function(res){
				var msg = "query request failed:";
				if(msgarea) that.disp_error_msg(msgarea, msg);
				else that.log_error_msg(msg, res, true);
			}
		});
	},
	/**
	 * generic query result checker with several standard error messages handling
	 * @param {Object} json	query results
	 * @param {String} job_label	label of current job to generate message string on error
	 * @param {String} job_target	target label of current job
	 * @param {DOMNode|Boolean} msgarea	optional element to display message, or true if only show console log
	 * @param {Boolean} test_rdfjson	set true if results format is RDF/JSON, not SPARQL json res
	 * @return {Array|Boolean|Integer}	results.bindings (or RDF/JSON) if success, 0 if 0 bindings, false if some errors. If test_rdfjson is set, returns array [type, results] where type is "rdfjson" or "bindings"
	 */
	check_res: function(json, job_label, job_target, msgarea, test_rdfjson){
		var that = this,
		jobinfo = " " + job_label + (job_target ? " for " + job_target : "");
		//failed or error response
		if(!json){
			return error_msg("[query error: no response on" + jobinfo + "]", "", true);
		}else if(json.status && json.status === "error"){
			var errmsg = "ajax error on" + jobinfo
			if(msgarea) this.disp_error_msg(msgarea, errmsg + ": " + json.response);
			return this.log_error_msg(errmsg, json, true);
		}
		//response is OK
		if(test_rdfjson && !json.head){
			//consider result is RDF/JSON if no head presents
			return ["rdfjson", json];
		}else if(json.head && json.head.status === "error"){
			//got reponse but some errors in query, etc.
			return error_msg("query error on" + jobinfo + ": " + json.head.msg, "", true);
		}else if (json.results.bindings.length === 0){
			//empty result. returns 0 instead of false, so that calling handlers can set no value results e.g. test_url_type
			if(!job_label) return 0;	//quiet
			var notfound_msg = "no" + jobinfo + " found";
			if(this.app.is_home_uri){
				error_msg(notfound_msg + (job_target ? "" : " for this resource"));
			}else if(this.app.uris){
				error_msg("", job_target ? notfound_msg : "no " + job_label + " found for <a href=\"" + this.app.uris.tgrsrc + "\">this resource</a>.");
			}else{
				error_msg(notfound_msg);
			}
			return 0;
		}
		//seems to have meaningful results
		return test_rdfjson ? ["bindings", json.results.bindings] : json.results.bindings;
		
		//treat message according to the setting. return value is always false
		function error_msg(msg, html, is_warning){
			if(msgarea){
				return (msgarea === true) ? 
				that.log_error_msg(msg, json, is_warning) :	//if msgarea is true, simply log to console
				that.disp_error_msg(msgarea, msg, html);	//otherwise, display message in the msgarea
			}else{
				//if no msgarea is provided
				return is_warning ?
				that.log_error_msg(msg, json, is_warning) :	//log to console if error
				push_log(msg, json)	//otherwise log to internal array
			}
		}
		//save log info in internal array, not disturbing console
		function push_log(msg, json){
			that.logs.push({"message": msg, "object": json});
			return false;
		}
	},
	/**
	 * display error message on display
	 * @param {DOMNode} msgarea	element to show the message
	 * @param {String} msg	error message plain string
	 * @param {String} html	error message HTML markup
	 */
	disp_error_msg: function(msgarea, msg, html){
		if(html) msgarea.innerHTML = html;
		else msgarea.innerText = msg;
		msgarea.className = "";
		return false;
	},
	/**
	 * log message to console
	 * @param {String} msg	a message string
	 * @param {Object} obj	an object related to the message
	 * @param {Boolean} is_warning	true if this is a warning message
	 */
	log_error_msg: function(msg, obj, is_warning){
		if(is_warning) console.warn(msg, obj);
		else console.log(msg, obj);
		return false;
	}
}


////@@ SELECT query result handler /////////////////////////////////////////

/**
 * a better table formatter for SPARQL select result
 * extention of Snorql.SPARQLResultFormatter (displays SELECT/ASK results)
 * @param {Object} json	SPARQL results in JSON format
 * @param {Object} namespaces	default nspfx to nsuri mapping
 * @param {Object} snql	calling object, i.e. instance of Snorql class
 */
function SPARQLSelectTableFormatter(json, namespaces, snql){
	//snorql reslt formatter that has rendering methos e.g. _getLinkMaker, _formatNode...
	this.sq_formatter = new SPARQLResultFormatter(json, namespaces, snql);
	//each tboby has rows to show in one unit (per std_tbl_rows)
	this.tbody = [];
	if(Snorqldef && Snorqldef._inc) Util.snq_extender(Snorqldef, Snorqldef._inc, ["sqr"]);
	var sqr = Snorqldef.sqr || {};	//Snorqldef object to override default
	//number of rows to show in one unit
	if(snql.uqparam.mode && snql.uqparam.mode === "min"){
		//for smaller display presentation. 2021-03-06
		this.std_tbl_rows = 15;
		Util.uri.lang_limit = [60, 120, 70, 65];
		Util.uri.lang_trim_offset = [[30, 25], [80, 30], [38, 23], [32, 20]];
		document.body.classList.add("min");
	}else if(Number(snql.uqparam.numpage)) this.std_tbl_rows = Number(snql.uqparam.numpage);
	else this.std_tbl_rows = sqr.std_tbl_rows || 20;
	this.current_page_rows = this.std_tbl_rows;
	//options to switch num rows in one unit
	this.rows_option = sqr.rows_option || [this.std_tbl_rows, 50, 100, "any"];
	this.row_count = 0;
	this.vtype = {};
	//sort related object 2021-12-10
	this.rsort = {
		rmap: [],	//array of [<tr> node, {var: value} object]
		current: "",	//keep current sort key (var_dir)
		vtype: {},	//type of each query variable (string|number)
		btn: []	//array of sort buttons
	};
	this.inc = null;	//increment parameters
	this.gal_params = {};
	this.ns = namespaces;
	this.snql = snql;
	this.qh = new GnrQueryHandler(this);
	//2022-02-18
	this.addex = new AddExtraInfo(this);
	//2024-11-16
	this.th_map = null;	//th var names to readable label mapping
}

//////functions of SPARQLSelectTableFormatter (accessible as snorql.sstf) /////////////////////////////////////////
SPARQLSelectTableFormatter.prototype = {
	/**
	 * generates result HTML table and title etc.
	 * @param {Object} div	HTML div element to append result table
	 * @param {Boolean} noTitle	true if no title element needed (when called from AddExtraInfo.osp)
	 */
	toDOM: function(div, noTitle) {
		//var is_count;	//where the query includes count var (aggregate query);
		var vars = this.sq_formatter._variables,
		one_res = this.sq_formatter._results[0];
    	if(document.body.getAttribute("data-type")==="prepare") document.body.removeAttribute("data-type");	//2024-07-20
		this.table = Util.dom.element("table");
		this.table.className = "queryresults";
		//if(!noTitle) is_count = Util.title.set(this, "SELECT", this.sq_formatter);
		//where the query includes count var (aggregate query);
		var is_countq = Util.title.set(this, "SELECT", this.sq_formatter, noTitle),
		//generate table
		theadr = this.setup_thead(this.table, vars, one_res);	//sq_formatter._createTableHeader();
    	this.create_tbody(this.table, theadr, is_countq, vars);
		//if num of results > std_tbl_rows prepare increment controls
		var inc_ctrl = this.setup_inc_ctrl(this.table),
		//gal_ctrl = this.sq_formatter.has_image_at_last ? this.gen_gallery_ctrl(this.table) : null;	//2022-11-27
		gal_ctrl = Util.queries.imgq_count ? this.gen_gallery_ctrl(this.table) : null,	//2022-11-27→2022-12-02
		map_ctrl = this.gen_geomap_ctrl(this.table, vars);	//2023-01-09
		//console.log(map_ctrl);
		if(inc_ctrl){
			//multi paged table
			if(gal_ctrl) inc_ctrl[0].p.appendChild(gal_ctrl);
			if(map_ctrl) inc_ctrl[0].p.appendChild(map_ctrl);
			div.appendChild(inc_ctrl[0].p);
			div.appendChild(this.table);
			if(inc_ctrl[1]) div.appendChild(inc_ctrl[1].p);
		}else{
			if(gal_ctrl || map_ctrl){
				var gm_p = Util.dom.element("p");
				if(gal_ctrl) gm_p.appendChild(gal_ctrl);
				if(map_ctrl) gm_p.appendChild(map_ctrl);
				div.appendChild(gm_p);
			}
			div.appendChild(this.table);
		}
		var as = this.snql.uqparam.as || Util.restbl_as || null;
		if(as){
			if(gal_ctrl && as === "gallery") this.toggle_gallery(this.table);
		}
		Util.queries.add_countq();
	},
	/**
	 * create tbody element to group up some result rows (in order to show/hide each group)
	 * to be called from toDOM() function
	 * @param {DOMNode} table	table element node to append tbody's
	 * @param {DOMNode} theadr	thead element node
	 * @param {Boolean} is_countq	whether query contains conut()
	 * @param {Array} vars	array of variable names
	 */
	create_tbody: function(table, theadr, is_countq, vars){
		var tbpos = -1,
		cis_tds = {},	//counted item subject td's
		top_var = vars[0],	//name of the first variable
		numv = vars.length,
		count_sum = 0;
		this.row_count = this.sq_formatter._results.length;
		this.sq_formatter._results.forEach(function(resul, i){
			Util.queries.current_row = resul;	//save current row of solutionset for query replace 2021-10-31
			if(i % this.std_tbl_rows === 0){
				this.tbody.push(Util.dom.element("tbody"));
				tbpos++;
				table.appendChild(this.tbody[tbpos]);
				if(tbpos) this.tbody[tbpos].className = "wait";
			}
			if(Object.keys(resul).length === 0) console.log("no item in row ", i);
			else{
				var row = this.sq_formatter._createTableRow(resul, i),
				sortmap = [row, {}, i];
				//prepare for add_elabels if var is uri
				if(!resul[top_var]) ; //same mistype varname as snorql._createTableRow
				else if(resul[top_var].type === "uri") cis_tds[resul[top_var].value] = row.firstChild;
				this.tbody[tbpos].appendChild(row);
				if(is_countq && resul.count) count_sum += Number(resul.count.value);	//2020-12-13
				for(var j=0; j<numv; j++){
					var vj = vars[j],
					valj = resul[vj] ? resul[vj].value : "";
					sortmap[1][vj] = valj;
				}
				this.rsort.rmap.push(sortmap);
			}
		}, this);
		if(is_countq){
			this.add_elabels(cis_tds, table, theadr);
			var cpos = this.sq_formatter._variables.indexOf("count");
			if(cpos > -1) theadr.childNodes[cpos].title = "total count = " + count_sum;
		}
	},
	/**
	 * setup result table header and prepare for row sort
	 * @param {DOMNode} table	<table> element node
	 * @param {Array} vars	list of query variables
	 * @param {Object} one_res	one sample result set
	 * @return {DOMNode}	<tr> node of table header
	 */
	setup_thead: function(table, vars, one_res){
		//optimize style depending on the number of vars
		var ncols = vars.length;
		if(ncols > 4) table.classList.add("plus5");
		else if(ncols > 2) table.classList.add("plus3");
		var that = this,
		thtr = this.sq_formatter._createTableHeader(this.th_map),	//header <tr>
		ths = thtr.childNodes,	//<th>s in header row
		thead = Util.dom.element("thead");
		//sort related 2021-12-10
		for(var i=0; i<ncols; i++){
			var v = vars[i],	//i-th query variable
			vres = one_res[v],	//first result object of variable v
			vrdt = vres ? (vres.datatype || "") : "",	//datatype URI of variable v
			holder = Util.dom.element("span", "", {"class": "sbholder"});
			holder.appendChild(sotrbtn("asc", "△"));
			holder.appendChild(sotrbtn("desc", "▽"));
			ths[i].appendChild(holder);
			this.vtype[v] = (vrdt.match(/(integer|decimal)$/) || v === "count") ? "number" : "string";
		}
		thead.appendChild(thtr);
		table.appendChild(thead);
		return thtr;
		
		//prepare sort button
		function sotrbtn(dir, symbol){
			//▵▿∆∇△▽⇧⇩⇒⇓⇑⏫⏬⯅⯆▴▾🖠🖡👇👆☟☝⬆⬇
			var btn = Util.dom.element("span", symbol, {
				"class": "sortbtn",
				"title": dir + "ending sort by " + v,
				"data-key": v,
				"tabindex": 0
			});
			btn.addEventListener("click", function(ev){sort_th(ev, dir);});
			btn.addEventListener("keydown", function(ev){sort_th(ev, dir);});
			that.rsort.btn.push(btn);
			return btn;
		}
		//sort function on click
		function sort_th(ev, dir){
			var tg = ev.target;
			that.sort_rows(tg.getAttribute("data-key"), dir);
			ev.stopPropagation();
			that.rsort.btn.forEach(function(bt){
				if(bt === tg && !bt.classList.contains("now")) bt.classList.add("now");
				else bt.classList.remove("now");
			});
		}
	},
	/**
	 * setup increment controls for table view, to be called from displayJSONResult() function
	 * @param {DOMNode} table	target table node
	 * @param {Integer} offset	SPARQL offset modifier value
	 * @return {Array}	a pair of increment control <p> node
	 */
	setup_inc_ctrl: function(table, offset){
		if(typeof offset === "undefined") offset = 0;
		if(this.row_count <= this.current_page_rows && !this.inc){
			//if number of result rows is smaller than view rows, no need to create the control
			var dispres = this.disp_res_counter(this.row_count);
			return [{p: Util.dom.element("span", dispres, {"class": "ctrl0"})}];	//must be an array of object(s)
		}
		var that = this,
		ctrlparam = {
			unit: this.current_page_rows, //this.std_tbl_rows,
			from: offset + 1,
			to: offset + this.current_page_rows, //this.std_tbl_rows,
			all: offset + this.row_count
		};
		//if this.inc already set, update (not create new control) otherwise create new controls
		var ctrl = this.inc ? this.update_inc(ctrlparam) : this.setup_new_inc(ctrlparam, table);
		this.update_pager();
		return ctrl;
	},
	disp_res_counter: function(count){
		return count + " result" + (count > 1 ? "s": "");
	},
	/**
	 * update existing controls with new params
	 * @param {Object} param	setup parameters
	 * @return {Array}	current pair of increment control objects
	 */
	update_inc: function(param){
		this.inc.maxpos = Math.floor((this.row_count - 1) / param.unit),
		this.inc.unit = param.unit;
		this.inc.all = param.all;
		this.inc.showpos = 0;	//reset to start
		var is_single_page = this.row_count <= param.to,	//all rows fit in a single page
		upto = is_single_page ? this.row_count : param.to;
		for(var i=0; i<2; i++){
			var ctrl = this.inc.ctrl[i];
			this.set_dirstate("left", "add", i);	//always reset to start
			ctrl.status.innerText = " " + param.from + " - " + upto + " / " + param.all + " ";
			if(is_single_page) this.set_dirstate("right", "add", i);
			else this.set_dirstate("right", "remove", i);
		}
		if(this.inc.sel){
			this.inc.sel.selected = this.rows_option.includes(param.unit) ? param.unit : "any";
			//in case called from gen_gallery_ctrl
			if(this.inc.sel.value !== param.unit) this.inc.sel.value = this.inc.sel.selected
			this.inc.sel.blur();
		}
		return this.inc.ctrl;
	},
	/**
	 * prepare new controls and setup
	 * @param {Object} param	setup parameters
	 * @param {DOMNode} table	target table node
	 * @return {Array}	a pair of increment control objects
	 */
	setup_new_inc: function(param, table){
		var ctrls = [],
		inc = {	//incremental control objects and parameters
			ctrl: ctrls,	//holding array of display rows controls at table top and bottom
			showpos: 0,	//current display page pos (0 base)
			maxpos: Math.floor((this.row_count - 1) / param.unit),	//last page num (0 base)
			unit: param.unit,	//num rows per page
			all: param.all,	//num rows of all results
			sel: null,	//row number selector
			pager: null,	//direct page pos input
			swtchr: null, //expand all/collapse ,
			offset: 0	//starting row position
		},
		ar = Util.is_ma ? {l:"◂", r:"▸", sp:" "} : {l:"⏴", r:"⏵", sp:"　"},	//Unicode arrow symbols availability depends on OS
		bparam = {	//row inc/decrement buttons param
			//≪≫«»⋘⋙⏩⏭⪡⪢◃▹◁▷◀▶◅▻◂▸⯇⯈ ⯏⯂⯌⯍
			topleft: {text: ar.l+ar.l+ar.sp, dir: -10, inistate: "wait", alt: "go to first"},
			left: {text: ar.l + "prev", dir: -1, inistate: "wait"},
			right: {text: "next" + ar.r, dir: +1, inistate: "active"},
			topright: {text: ar.r+ar.r+ar.sp, dir: +10, inistate: "active", alt: "go to last"},	//firefox needs tailing full-width space
		},
		inc_text = " " + param.from + " - " + param.to + " / " + param.all + " ";	//page increment info text
		this.inc = inc;
		//creates two controls for both above and below the table
		for(var i=0; i<2; i++) ctrls.push(this.create_inc_ctrl(bparam, inc_text, i));
		this.gen_tbrchanger(inc, table);
		//ctrls[0] is above the table, [1] is bellow
		ctrls[0].p.appendChild(this.gen_pager(inc));
		ctrls[1].p.appendChild(inc.sel);
		ctrls[1].p.appendChild(inc.swtchr);
		return ctrls;
	},
	/**
	 * create one actual object of increment control elements
	 * @param {Object} param	setup parameters
	 * @param {String} inc_text	control status text
	 * @param {Integer} i	control object index
	 * @return {Object}	generated increment control object
	 */
	create_inc_ctrl: function(param, inc_text, i){
		var that = this, 
		ctrl = {
			p: Util.dom.element("p"),
			status: Util.dom.element("span")
		};
		ctrl.p.className = "incCtrl ctrl" + i;
		ctrl.status.appendChild(Util.dom.text(inc_text));
		Object.keys(param).forEach(function(key){
			ctrl[key] = Util.dom.element("span");
			ctrl[key].appendChild(Util.dom.text(param[key].text));
			ctrl[key].className = "pseudolink " + param[key].inistate;
			if(param[key].alt){
				ctrl[key].setAttribute("title", param[key].alt);
				ctrl[key].classList.add("skipper");
			}else ctrl[key].classList.add(key);
			ctrl[key].addEventListener("click", function(){that.set_view(param[key].dir);}, false);
			ctrl[key].addEventListener("keydown", function(){that.set_view(param[key].dir);}, false);
			if(i===0) ctrl[key].setAttribute("tabindex", 0);
			ctrl.p.appendChild(ctrl[key]);
			if(key === "left") ctrl.p.appendChild(ctrl.status);
		});
		return ctrl;
	},
	/**
	 * generates select element to change number of rows to display
	 * @param {Object} inc	object to hold inc controls
	 * @param {DOMNode} table	<table> element to show query results
	 */
	gen_tbrchanger: function(inc, table){
		//display row number selector
		var that = this,
		sel = Util.dom.element("select");
		this.rows_option.forEach(function(num){
			var opt = Util.dom.element("option", num);
			if(that.current_page_rows === num) opt.setAttribute("selected", "selected");	//std_tbl_rows
			sel.appendChild(opt);
		});
		sel.addEventListener("change", function(ev){
			var formatter = that,
			val = ev.target.value,
			selnum = val === "any" ? ask_number() : Number(val);
			if(selnum !== that.current_page_rows) that.reset_tbody(selnum);	//std_tbl_rows
		});
		inc.sel = sel;
		//show all|collapse rows switcher 2019-02-11
		var switcher = Util.dom.element("span", "show all");
		switcher.className = "switcher";
		switcher.addEventListener("click", function(ev){
			if(table.classList.contains("showall")){
				table.classList.remove("showall");
				ev.target.innerText = "show all";
			}else{
				table.classList.add("showall");
				ev.target.innerText = "collapse";
			}
		}, false);
		inc.swtchr = switcher;
		//return sel;
		function ask_number(){
			var num = prompt("set number of table rows to:", that.current_page_rows);
			if(num.match(/^(\d+)/)) return Number(RegExp.$1);
			else return that.current_page_rows;
		}
	},
	/**
	 * generates direct page set input
	 * @param {Object} inc	object to hold inc controls
	 * @return {DOMNode}	generated pager (wrapper) <span> element
	 */
	gen_pager: function(inc){
		var that = this,
		pager = Util.dom.element("span", "", {"class": "pager"}),
		pnow = Util.dom.element("input"),
		pall = Util.dom.element("span");
		inc.pager = {
			now: pnow,
			all: pall
		};
		//this.update_pager() will be called in setup_inc_ctrl
		pnow.addEventListener("change", function(ev){
			that.set_view(null, Number(ev.target.value));
		}, false);
		pager.appendChild(pnow);
		pager.appendChild(pall);
		return pager;
	},
	/**
	 * update pager's current page pos and all pages num. called from setup_inc_ctrl on new setup and reset tbody
	 */
	update_pager: function(){
		this.inc.pager.now.value = this.inc.showpos + 1;
		var numpages = this.inc.maxpos + 1;
		this.inc.pager.all.innerText = " / " + numpages + " page" + (numpages > 1 ? "s" : "");
	},
	/**
	 * change table view (displayed rows), called by increment control elements
	 * @param {Integer} direction	increment the disp rows if +1, decrement if -1
	 * @param {Integer} pos	optional direct page set via pager input. page number is 1 base
	 */
	set_view: function(direction, pos){
		if(pos){
			//when called from pager event
			pos--;	//input pos is 1 base
			if(pos === this.inc.showpos || pos < 0 || pos > this.inc.maxpos) return;
			else direction = (pos < this.inc.showpos) ? -2 : 2;
		}
		if(direction < 0 && this.inc.showpos > 0){
			this.tbody[this.inc.showpos].classList.add("wait");
			if(direction === -1) this.inc.showpos--;
			else this.inc.showpos = pos || 0;
			this.tbody[this.inc.showpos].classList.remove("wait");
			for(var i=0; i<2; i++){
				if(this.inc.showpos === 0) this.set_dirstate("left", "add", i);
				if(this.inc.showpos === this.inc.maxpos - 1 || direction < -1) this.set_dirstate("right", "remove", i);
			}
		}else if(direction > 0 && this.inc.showpos < this.inc.maxpos){
			this.tbody[this.inc.showpos].classList.add("wait");
			if(direction === 1) this.inc.showpos++;
			else this.inc.showpos = pos || this.inc.maxpos;
			this.tbody[this.inc.showpos].classList.remove("wait");
			for(var i=0; i<2; i++){
				if(this.inc.showpos === 1 || direction > 1) this.set_dirstate("left", "remove", i);
				if(this.inc.showpos === this.inc.maxpos) this.set_dirstate("right", "add", i);
			}
		}else return;
		
		for(var i=0; i<2; i++) this.inc.ctrl[i].status.innerText = " " + 
		(this.inc.showpos * this.inc.unit + this.inc.offset + 1) + " - "
		+ (Math.min((this.inc.showpos+1) * this.inc.unit, this.row_count) + this.inc.offset)
		+ " / " + this.inc.all + " ";
		if(!pos) this.inc.pager.now.value = this.inc.showpos + 1;
	},
	/**
	 * set direction button status
	 * @param {String} which	left|right
	 * @param {String} action	add|remove
	 * @param {Integer} i	control node index
	 */
	set_dirstate: function(which, action, i){
		this.inc.ctrl[i][which].classList[action]("wait");
		this.inc.ctrl[i]["top"+which].classList[action]("wait");
	},
	/**
	 * updates <tr>s in each <tbody>, and changes the number of rows to display if specified
	 * @param {Integer} numrows	number of rows to display, or undefined when num rows not changed (on sort)
	 */
	reset_tbody: function(numrows){
		//this.std_tbl_rows = numrows;
		var table = this.table,
		showpos = 0,	//position of <tbody> to show
		tbpos = -1;	//<tbody> position counter in <tr> loop
		//remove current rows
		for(var tb=0, tbn=this.tbody.length; tb<tbn; tb++){
			if(this.tbody[tb].parentNode === table){
				table.removeChild(this.tbody[tb]);
				this.tbody[tb].innerHTML = "";
			}
		}
		if(numrows) this.current_page_rows = numrows;	//new rows setting
		else showpos = this.inc ? this.inc.showpos : 0;	//no this.inc set if single page
		//reorganize tbodies
		for(var i=0; i <this.row_count ; i++) {
			if(i % this.current_page_rows === 0){	//this.std_tbl_rows
				if(!this.tbody[++tbpos]) this.tbody.push(Util.dom.element("tbody"));
				table.appendChild(this.tbody[tbpos]);
				if(tbpos === showpos) this.tbody[tbpos].classList.remove("wait")
				else this.tbody[tbpos].className = "wait";
			}
			this.tbody[tbpos].appendChild(this.rsort.rmap[i][0]);
		}
		//reset controls if number of rows changed
		if(numrows) this.setup_inc_ctrl(table);
		
	},
	/**
	 * sort result table rows 2021-12-10
	 * @param {String} v	variable name to sort
	 * @param {String} dir	sort direction i.e. asc|desc
	 */
	sort_rows: function(v, dir){
		var vd = v + "_" + dir;
		if(vd === this.rsort.current){
			//if already sorted, reset to the original order (array 3rd elt is the original row index)
			this.rsort.rmap.sort(function(a, b){return a[2] - b[2];});
			vd = "";
		}else if(dir === "asc"){
			if(this.vtype[v] === "string") this.rsort.rmap.sort(function(a, b){return a[1][v] > b[1][v] ? 1 : -1;});
			else this.rsort.rmap.sort(function(a, b){return a[1][v] - b[1][v];});
		}else{
			if(this.vtype[v] === "string") this.rsort.rmap.sort(function(a, b){return b[1][v] > a[1][v] ? 1 : -1;});
			else this.rsort.rmap.sort(function(a, b){return b[1][v] - a[1][v];});
		}
		this.rsort.current = vd;
		this.reset_tbody();
	},
	/**
	 * switch table view and gallery view. 2022-11-27
	 * @param {DOMNode} table	<table> element to switch views
	 * @return {DOMNode}	controller element to switch views
	 */
	gen_gallery_ctrl: function(table){
		var that = this, params,
		leader = (Util.is_ma ? "▸" : "⏵") + "as ",
		gal_ctrl = Util.dom.element("span", leader + "gallery", {"class": "switcher"});
		this.gal_params = params ={"ctrl": gal_ctrl, "leader": leader};
		gal_ctrl.addEventListener("click", function(ev){
			that.toggle_gallery(table);
		}, false);
		return gal_ctrl;
	},
	//toggle between table and gallery modes
	toggle_gallery: function(table){
		if(!table) table = this.table;
		var params = this.gal_params;
		var numcols, mod;	//to calc fitting num of rows
		if(table.classList.contains("gallery")){
			table.classList.remove("gallery");
			params.ctrl.innerText = params.leader + "gallery";
		}else{
			numcols = Math.floor(table.parentElement.clientWidth / 218);	//200px + td padding + tr margin
			if(this.inc && (mod = (this.current_page_rows % numcols))){
				//adjust display rows to align gallery view
				this.reset_tbody(this.current_page_rows + (numcols - mod));
				//that.reset_tbody(that.current_page_rows - mod);
			}
			table.classList.add("gallery");
			params.ctrl.innerText = params.leader + "table";
		}
	},
	/**
	 * add cluster map if geo variables available 2023-01-09
	 * @param {DOMNode} table	<table> element to switch views
	 * @param {Array} vars	query variables
	 * @return {DOMNode|null}	controller element to show/hide map, or null unless geo vars
	 */
	gen_geomap_ctrl: function(table, vars){
		//find geo variables from query results
		var vnmap = {},
		vcand = Util.map.clust.geo_vcand;
		["lat", "lon"].forEach(function(vs){
			vcand[vs].some(function(vname){
				if(vars.includes(vname)){vnmap[vs] = vname; return true;}
			});
		});
		if(!vnmap.lat || !vnmap.lon) return null;	//nothing unless geo variables
		["label", "img", "link"].forEach(function(vs){
			vcand[vs].some(function(vname){
				if(vars.includes(vname)){vnmap[vs] = vname; return true;}
			});
		});
		return Util.map.clust.prepare(this.sq_formatter._results, vnmap, table);
	
	},
	/**
	 * add English labels for counted item subject td's
	 * @param {Object} cis_tds	object that holds counted item subject td elements w/ 1st col value as a key
	 * @param {DOMNode} table	table element node of results display
	 * @param {DOMNode} theadr	thead element node
	 */
	add_elabels: function(cis_tds, table, theadr){
		var keyarr = Object.keys(cis_tds);
		if(keyarr.length === 0) return;	//only if uri vars
		else if(keyarr.length > 1000) keyarr = keyarr.slice(0, 999);
		var that = this,
		enlbl = " en labels",
		query = "SELECT distinct ?cv ?en WHERE{\n\tVALUES ?cv {\"" + keyarr.join('" "') + "\"}\n" +
			"\tBIND(IRI(?cv) as ?s)\n\t?s <http://schema.org/name> ?en . FILTER(lang(?en)=\"en\")\n}",
		service = this.qh.set_service("POST"),
		binds,
		add_label = function(res){
			if(!(binds = that.qh.check_res(res, "en labels"))) return false;
			binds.forEach(function(bind){
				var td = cis_tds[bind.cv.value],
				label = Util.str.trim(bind.en.value, 40, [36, 0]),
				span = Util.dom.element("span", label);
				span.className = "subtext";
				td.appendChild(span);
			});
		};
		//switcher
		var btn = Util.dom.element("span", "add" + enlbl, {"class": "subtext pseudolink"});
		btn.addEventListener("click", function(ev){
			var t = this.innerText;
			if(t.match(/^add/)) do_query();
			else if(t.match(/^show/)){
				table.classList.remove("nosubtext");
				this.innerText = "hide" + enlbl;
			}else{
				table.classList.add("nosubtext");
				this.innerText = "show" + enlbl;
			}
		});
		if(Util.ualang !== "ja") do_query();	//add later if ja
		theadr.firstChild.appendChild(btn);
		
		//get labels by query and add them
		function do_query(){
			that.qh.handler(service, query, add_label);
			btn.innerText = "hide" + enlbl;
		}
	}
};




////@@ other ////////////////////////////////////////////////////////
//★Util moved to util.js 2024-11-09

Snorql._set_message = function(status, json){
	var message;
	if(status < 3){
		var msgs = [
			["[クエリエラーです。応答がありません]", "応答のエラーです: ", "クエリからエラーが返されました: "],
			["[query error: no response]","ajax error: ","query status error:"]
		][Util.langidx];
		message = msgs[status];
		if(status === 1) message += json.response;
		else if(status === 2) message += json.head.msg;
	}else message = Util.snorql_nores_message();
	document.body.classList.remove("prepare", "describe"); //2024-11-18
	return message;
};
//for IE
if(!Array.prototype.hasOwnProperty("includes")){
	Array.prototype.includes = function(tgelt){
		return (this.indexOf(tgelt) === -1) ? false: true;
	}
}
if(!Element.prototype.hasOwnProperty("closest")){
	Element.prototype.closest = function(tgelt){
		var myelt = this.parentElement;
		do{
			if((myelt.tagName === tgelt)) return myelt;
		}while((myelt = myelt.parentElement));
		return null;
	}
}