// Utilities to be called from any class
// separate file from snorql_ldb.js 2024-11-09
var Util = {
	//snorql_def.jsに記述しておき、Snorql.init_homedefで設定する
	homelabel: null,	//Snorql for %homelabel%
	datauri: "",
	//preferred language setting of the browser. changed to 'ualang' from 'ulang' 2021-02-10
	ualang: (navigator.userLanguage || navigator.language).substr(0, 2).toLowerCase(),
	//for some Unicode symbols of which availablity depend on OS
	is_ma: navigator.userAgent.toLowerCase().match(/(android|iphone|ipad|mac os)/),
	//snorql_ldb's default language for displaying message. can override with Snorqldef.home.default_lang
	default_lang: "ja",
	//index to determine which element of multlang label will be used: 0=default, 1=other
	langidx: 0,
	//indicates whether JPS specific feature to be used
	is_jpscompat: null,
	ldb: {},	//Snorqldef.ldb
	homedef: null,	//snorql.homedef
	current_query: null,
	uqparam: {},	//parsed url query parameters
	hvparam: {},	//parsed hash (fragment) parameters
	elts: {},
	tguri: null,	//target_uri for desciber
	preset: function(param){
		//any function to execute prior to snorql.init();
	},
	simple_mode: null,	//set simpler class if in simple mode
	snql: null,	//snorqlオブジェクト
	restbl_as: null,	//set result table as gallery etc within script instad of 'as' url param 2025-04-22
	skip_intro: false,	//if no query text and want to skip intro, set true 2025-07-28
	/**
	 * initialize Util properties. is called from snorql.init();
	 * @param {Object} snql	snorql object
	 * @param {Object} qparam	customize query parameters
	 */
	init: function(snql, qparam, old){
		var elts, uqparam, homedef;
		this.snql = snql;
		if(snql.rparam) this.tguri = snql.rparam.desc_uri;	//2024-09-03
		if(old){
			//＠＠temporal to find old snorql.js call (which uses 3 params)
			elts = qparam;
			uqparam = old;
			homedef = this.homedef = snql;
			snql = snorql;
			snql.qtype = "";
		}else{
			//since 2024-08-31
			this.elts = elts = snql.elts; //id to DOM node map set in snorql.init()
			uqparam = snql.uqparam;
			homedef = this.homedef = snql.homedef;	//Snorqldef.homedef + props added in snorql.init(). homedef is at least {}
			this.queries.describer_uri = snql.describer_uri;	//2024-09-06
		}
		if(uqparam.lang) this.ualang = uqparam.lang;	//lang=en will override default lang 2023-12-01
		this.langidx = this.ualang === this.default_lang ? 0 : 1;
		if(typeof(homedef.uri) === "string"){
			this.is_jpscompat = false;
		}
		var snqldef = this.init_snqldef(Snorqldef, homedef, snql);
		if(Util.is_ma) document.body.classList.add(Util.is_ma[1] === "android" ? "isa" : "ism");
		if(uqparam) this.uqparam = uqparam;	//2022-12-19
		var hvparam = this.hvparam = this.uri.parse_fragparam();
		var ver = Util.dom.element("span", " " + _sldb_version, {"class": "misc"}),
		footer = document.querySelector("#snorql_credit") || document.querySelector("footer");
		if(elts){
			if(elts.pwrdby) footer.insertBefore(ver, elts.pwrdby.nextSibling);
			if(!elts.qsection) elts.qsection = document.getElementById("qsection");	//＠＠snorql.jsが更新されるまで
			//could prepare a form field to save explanatory comment
			//if(elts.qform && !elts.qform[this.queries.exc_qparam]) this.queries.prepare_exc_fld(elts.qform);
			if(snqldef.simpler /*&& elts.qsection && snql.qtype==="DESCRIBE"*/) this.set_simpler(snql, snqldef.simpler, elts);
		}else if(!footer){
			return;
		}
		else footer.appendChild(ver);
		this.map.init();
		//拡張での追加初期化処理2024-11-26
		if(this.post_init) this.post_init(footer);

		//2024-03-06
	},
	init_snqldef: function(snqldef, homedef, snql){
		if(!Snorqldef) return {};
		if(snqldef.ldb) this.ldb = snqldef.ldb;
		if(!this.elts.qsection) return snqldef;
		if(snqldef.qtemplate) Util.queries.sd_templ = snqldef.qtemplate;
		if(snqldef.example){
			this.example.exdefs = snqldef.example;
			if(snqldef.example_ns) this.example.ns = snqldef.example_ns;
			this.example.spread_selector = ! homedef.example_selector_nospread;
		}
		if(snqldef.query_preamble_def) Util.queries.preamble_def = snqldef.query_preamble_def;
		if(snqldef.askex && snqldef.askex.distiller){
			this.uri.distiller.init(snqldef.askex.distiller);
			if(CMEditor) Util.more.cmsetup(CMEditor, snql.elts);	//cmsetup works only if distiller uri
		}
		//override h1 2024-08-26
		if(snql.homedef.use_own_h1){
			//if home.use_own_h1 is true, then "Snorql for" will not be prepended on <h1>
			if(!this.elts.title) this.elts.title = document.getElementById("title");
			var pbl = snql._poweredByLabel, //own_heading; //= this.homelabel
			pblink = snql.homedef.set_h1_link || null,
			pbelt = pblink ? Util.dom.element("a", pbl, {"href": pblink}) : Util.dom.text(pbl);
			//not simply set <h1> innerText but override _displayEndpointURL, because it will called eventually
			snql._displayEndpointURL=function(label){
				//default _displayEndpointURL places "Snorql for" before label (which is homelabel)
				this._display(pbelt, 'title');
			}
		}
		return snqldef;
	},
	/**
	 * simpler presentation 2024-10-20
	 * @param {Object} snql	calling snorql instance
	 * @param {Object} simpler	Snorql_def simpler parameter definition object
	 * @param {Object} elts	Snorql elements info
	 */
	set_simpler: function(snql, simpler, elts){
		var qs_close_cond = simpler.qsection_toggle,
		qs_h2 = simpler.qsection_h2,
		mode_class = simpler.use_mode,
		qsec_hidden = false ;
		if(elts.qsection){
			if(qs_close_cond) qsec_hidden = this.qsection_switcher(elts, qs_close_cond, snql.qtype);
			if(qs_h2) this.set_qsection_h2(elts.qsection, qs_h2);
		}else qsec_hidden = true;	//qsectionがない＝隠されている2025-06-09
		
		if(mode_class){	// && elts.res_section → footerも含めてsimplerを適用できるようにbodyに変更。2024-11-21
			if(mode_class !== "none"){
				//qsec_hiddenではない＝SPARQL結果からの呼び出しなど
				if(qsec_hidden && snql.qtype !== "SELECT") document.body.classList.add(mode_class);	//elts.res_section.classList.add(mode_class);
			}
			//add_mode_toggler
			this.simple_mode = mode_class;
			//切り替えスイッチなどが必要なら拡張で追加する。h2など他の要素も切り替えるならupdate_h2拡張からでもよい
			if(this.simpler_set_switcher) this.simpler_set_switcher(mode_class);
		}
	},
	/**
	 * toggle SPARQL Query section 2024-08-31
	 * @param {Object} elts	Snorql elements info
	 * @param {String} qs_close_cond	qsection toggle condition type
	 * @param {String} qtype	Query type
	 * @return {Boolean} 	true if qs_close_cond match and section simpler mode set (hidden)
	 */
	qsection_switcher: function(elts, qs_close_cond, qtype){
		var qsec = elts.qsection,
		rsec = elts.res_section,
		pfxtxt = document.getElementById("prefixestext"),
		qh2 = qsec.querySelector("h2"),
		qh2sibl = qh2.nextSibling,
		qdiv = this.dom.element("div"),
		qlabels = Util.switcher_labels(["SPARQL検索クエリ編集セクション", "SPARQL query editor section"]),
		swtchr = this.dom.element("span", "▼", {"class": "switcher", "title": qlabels.hide});
		qsec.insertBefore(qdiv, elts.qform);
		if(pfxtxt) qdiv.appendChild(pfxtxt);
		qdiv.appendChild(elts.qform);
		qsec.insertBefore(swtchr, qdiv);
		qsec.classList.add("toggle");
		swtchr.addEventListener("click", function(){
			showhide(qsec.classList.contains("hide"));
		});
		qh2.addEventListener("click", function(){
			showhide(qsec.classList.contains("hide"));
		});
		qh2.title = qlabels.hide;
		if(qh2sibl.nodeType === document.TEXT_NODE) qh2sibl.parentNode.removeChild(qh2sibl);
		//condition test for initial toggle status
		if(rsec && rsec.classList.contains("intro")) return false;	//initial introduction status
		else if((qs_close_cond === "always")
			|| (qs_close_cond === "non-sel" && 
				//'non-sel' is when only non select and comes from non select query (user may want to try another query)
				!location.search.match(/^\?query=.*select/i) && !document.referrer.match(/\?query=.*select/i))
			|| (qs_close_cond === "describe" && !location.search.match(/^\?query=.*select/i))
				//'describe' also excludes inner select from app 2024-11-20
		){
			//if switcher close condition match
			showhide(false);	//not show = qsection is hidden
			return true;	//simple mode set
		}else return false;	//not simple mode
		
		//SPARQL Query section toggleler
		function showhide(to_show){
			if(to_show){
				qsec.classList.remove("hide");
				swtchr.innerText = "▼";
				qh2.title = swtchr.title = qlabels.hide;
			}else{
				qsec.classList.add("hide");
				swtchr.innerText = "▶";
				qh2.title = swtchr.title = qlabels.show;
			}
		}
	},
	/**
	 * set SPARQL editor h2
	 * @param {Object} qsection	SPARQL query section div
	 * @param {String} qs_h2	text of <h2>
	 */
	set_qsection_h2: function(qsection, qs_h2){
		qsection.querySelector("h2").innerText = qs_h2;
	},
	/**
	 * preset switcher tooltip labels 2024-09-02
	 * @param {Array} objlabels	[ja, en] labels of target object
	 * @param {Array} actions	optional array of actions for the keys of return object
	 * @return {Object}	lang deretmined labels with actions as their keys
	 */
	switcher_labels: function(objlabels, actions){
		var labels = {},
		jact = {"show": "開く", "hide": "閉じる", "close": "閉じる"};
		if(!actions) actions = ["show", "hide"];
		actions.forEach(function(actn){
			labels[actn] = this.set_combined_lang_labels("verb", objlabels, [jact[actn], actn], this.langidx);
		}, this);
		return labels;
	},
	/**
	 * set v-o style label for both Ja order and En order. see switcher_labels for usage example 2024-09-02
	 * @param {String} type	conjunction type
	 * @param {Array} v	[j, e] labels of V
	 * @param {Object} o	[j, e] labels of O
	 * @param {Integer} lang	language index: 0 is default lang, 1 is english
	 * @return {String|Array}	if lang provided, label of that lang, otherwise [j, e] label
	 */
	set_combined_lang_labels: function(type, v, o, lang){
		var glues = {"verb": ["を", " "], "posess": ["の", " of "], "in": ["中", " in "]},
		labels = [
			v[0] + glues[type][0] + o[0],	//日本語順
			o[1] + glues[type][1] + v[1]	//英語順
		];
		return typeof(lang) === "undefined" ? labels : labels[lang];
	},
	/**
	 * if Snorqldef._inc presents, each prop val of Snorqldef will be replaced by that of incs 2024-09-03
	 * NOTE Snorqldef.vars and .home are integrated in snorql, they must be passed to this method before snorql.start
	 * @param {Object} snqldef	base Snorqldef defined in snorql_def.js
	 * @param {Object} incs	object to add Snorqldef
	 * @param {Array} nprops	list of properties to examine nested
	 * @param {String} spkey	optional incs key to copy to root of snqldef
	 */
	snq_extender: function(snqldef, incs, nprops, spkey){
		for(var key in incs){
			//basic properties eg ["ldb", "askex"] have nested prop defs, so examine only defined in incs
			if(nprops.includes(key)) extend_each(incs[key], snqldef[key]);
			//inc[spkey] has properties that shuold be copied to root level of snqldef
			else if(key === spkey) extend_each(incs[key], snqldef);
		}
		
		//examine nested properties
		function extend_each(from, to){
			for(var prop in from) to[prop] = from[prop];
		}
	},
	//toggle classname of an element (e.g. called from 'image' <th> to toggle <table> class, set by _createTableHeader)
	cls_toggler: function(elt, classname){
		if(elt.classList.contains(classname)) elt.classList.remove(classname);
		else elt.classList.add(classname);
	},
	//easy DOM handlers
	dom: {
		byid: function(id){
			return document.getElementById(id);
		},
		element: function(elt, str, attr, styles){
			var node = document.createElement(elt);
			if(str) node.innerText = str;	//2019-02-11
			if(attr){
				if(attr instanceof Array){
					console.warn("obsolete dom.element method as array of attrs:", elt, attr);
					attr.forEach(function(at){node.setAttribute(at[0], at[1]);});	//2020-03-24
				}else for(var key in attr){node.setAttribute(key, attr[key]);}	//2024-09-04
			}
			if(styles) this.set_style(node, styles);	//from YUtil 2024-11-10
			return node;
		},
		text: function(str){
			return document.createTextNode(str);
		},
		sve: function(elt, attrs){
			var e = document.createElementNS("http://www.w3.org/2000/svg", elt);
			if(attrs) attrs.forEach(function(attr){e.setAttribute(attr[0], attr[1])});
			return e;
		},
		//table for describe query results
		prepare_desc_table: function(table){
			if(!table) table = this.element("table");
			table.classList.add("describe");
			var col = [this.element("col"), this.element("col")];
			col[0].className = "term";
			col.forEach(function(c){table.appendChild(c);});
			return table;
		},
		//from YUtil 2024-11-10
		set_style(obj, styles){
			for(var key in styles) obj.style[key] = styles[key];
		}
	},
	
	////// URL and URIs
	ua_chrome: navigator.userAgent.match(/Chrome\/(\d+)\./),
	//change link with a modifier key (eg. external link with a parameter)
	link_modifier: function(tgelt, url, modifier){
		var key = modifier || "Shift";
		tgelt.addEventListener("click", function(ev){
			if(ev.getModifierState(key)) location.href=url;
		});
	},
	//very simple XHr handler (see add_img_plus_from_isbn)
	xhr:{
		getp: function(url, onsuccess){
			var that = this;
			return new Promise(function(onsuccess){
				that.get(url, onsuccess);
			});
		},
		get: function(url, onsuccess, onerror, reqtype){
			this.req(url, "GET", "", onsuccess, onerror, reqtype);
		},
		post: function(url, param, onsuccess, onerror, reqtype){
			var params = [];
			for(var key in param){
				params.push(encodeURIComponent(key) + "=" + encodeURIComponent(param[key]));
			}
			this.req(url, "POST", params.join("&").replace(/%20/g, "+"), onsuccess, onerror, reqtype);
		},
		head: function(url, onsuccess, need_proxy){
			if(need_proxy) url = Util.uri.use_proxy() + url;
			var xreq = new XMLHttpRequest();
			xreq.onload = function(){
				var res = {"status": xreq.status}, key, val;
				xreq.getAllResponseHeaders().split("\r\n").forEach(function(h){
					[key, val] = h.split(": ");
					res[key] = val;
				});
				onsuccess(res);
				return true;
			}
			try{
				xreq.open("HEAD", url, true);
				xreq.send();
			}catch(e){
				console.error(e);
			}
			//this.req(url, "HEAD", "", onsuccess);
		},
		req: function(url, method, paramstr, onsuccess, onerror, reqtype){
			var xreq = new XMLHttpRequest();
			xreq.onload = function(){
				if(method === "HEAD"){
					var res = {"status": xreq.status}, key, val;
					xreq.getAllResponseHeaders().split("\r\n").forEach(function(h){
						[key, val] = h.split(": ");
						res[key] = val;
					});
					onsuccess(res);
					return true;

				}else if(xreq.status === 200) {
					var resvar = (xreq.responseType === "json") ? xreq.response: (
						(xreq.responseType === "text") ? xreq.responseText : xreq.JSON.parse(xreq.responseText)
					);
					onsuccess(resvar);
					return true;
				}else{
					if(onerror){
						onerror(xreq.status, xreq.statusText, xreq);
					}else{
						console.error(xreq.status, xreq.statusText, url);
					}
					return false;
				}
			}
			try{
				xreq.open(method, url, true);
				if(method === "POST") xreq.setRequestHeader("Content-Type", "application/x-www-form-urlencoded");
				xreq.responseType = reqtype || "json";
				xreq.send(paramstr);
			}catch(e){
				console.error(e);
			}
		}
	},

	//////string utilities
	str: {
		//replaces %s1%, %s2%, ... embeded in template withe [replace1, replace2, ....], see intro()↓
		sprintf: function(templ, replace_arr){
			replace_arr.forEach(function(rep, i){
				templ = templ.replace("%s" + i + "%", rep);
			});
			return templ;
		},
		//easy sprintf("%03d")
		numformat: function(num, zeros){
			return (zeros + num).slice(- zeros.length);
		},
		//trim string longer than limit as 0～offset[0] + " ..." + last offset[1]
		trim: function(str, limit, offset){
			var len = typeof(str) === "string" ? str.length : 0;
			if(len > limit){
				str = str.substr(0, offset[0])
				+ " ..." + (offset[1] ? " " + str.substr((len - offset[1]), offset[1]) : "");
			}
			return str;
		},
		//returns current lang index text
		langtext: function(text){
			return text instanceof Array ? text[Util.langidx] : text;
		},
		//unescape Unocode \uXXXX to normal character
		uni_unescape: function(str){
			return str.replace(/\\u([a-fA-F0-9]{4})/g, function(mstr, mar1) {
				return String.fromCharCode(parseInt(mar1, 16));
			});
		},
		rset: function(set, ofst){
			var sv = "https://";
			set.forEach(function(ch){sv += String.fromCharCode(ch + ofst);});
			return sv;
		}
	},
	//removed nav.save_uris, nav.test_saved
	//introduction to be displayed when no query
	intro: function(hdef, ressec, endpoint){
		if(this.skip_intro) return;
		var lang = this.ualang === "ja" ? 0 : 1,
		idef = hdef.intro,
		intro_tmpl = hdef.intro_tmpl || [
			"%s0%は、SPARQLクエリ構築支援と分かりやすい結果表示のために、%s1%を拡張したツールです。アプリケーションからのSPARQLクエリには%s2%を利用してください。",
			"%s0% is an extension of %s1% to make SPARQL query building easier and show results much understandable. Use %s2% for application query."
		],
		intro_bendp = hdef.intro_bendp || ["基本エンドポイント", "basic endpoint"],
		homelink = "<a href=\"" + hdef.uri + "\">" + hdef.label + "</a>",
		snorqllink = "<a href=\"https://github.com/kurtjx/SNORQL\">Snorql</a>",
		eplink = "<a href=\"" + endpoint + "\">" + intro_bendp[this.langidx] + "</a>";
		document.querySelector("header").classList.add("intro");
		gen_elt(ressec, "p", Util.str.sprintf(intro_tmpl[this.langidx], ["Snorql for " + hdef.label, snorqllink, eplink]));
		if(idef){
			var ul = this.dom.element("ul");
			idef.forEach(function(v){
				gen_elt(ul, "li", Util.str.langtext(v));
			});
			ressec.appendChild(ul);
		}
		ressec.classList.add("intro");
		
		function gen_elt(pelt, type, html){
			var elt = Util.dom.element(type);
			elt.innerHTML = html;
			pelt.appendChild(elt);
		}
	},
	//hilite any section with query selector specified by param hilite. 2023-02-09
	check_hilite: function(){
		var hv = this.uqparam.hilite || this.hvparam.hilite;	//also works with hash 2023-12-05
		if(! hv);
		var m, nodes, sel = decodeURIComponent(hv);
		if((m = sel.match(/^(.+)\[([\d,]+)\]$/))){
			//selector[pos1,pos2...]
			if(!(nodes = document.querySelectorAll(m[1]))) return;
			var poses = m[2].split(/,/);
			poses.forEach(function(pos){
				nodes[pos].classList.add("qshilite");
			});
			nodes[poses[0]].scrollIntoView({block: "center"});	//2023-12-05
		}else{
			//simple selector = all matched nodes
			if(!(nodes = document.querySelectorAll(sel))) return;
			nodes.forEach(function(node){
				node.classList.add("qshilite");
			});
		}
		
		function set_footer(){
			var viwportH = window.innerHeight,
			bodyH = document.body.scrollHeight;
			if(viwportH > bodyH){
				var footer = document.querySelector("footer");
				footer.style.position = "absolute";
				footer.style.bottom = 0;
			}
			return true;
		}

	},
	//hilite test for ...?
	hilite: function(elt){
		var m = elt.innerText.match(/\(excerpts re\. (\w+)\)/);
		if(!m) return;
		elt.innerHTML = elt.innerHTML.replace(new RegExp("(" + m[1] + ")", "ig"), "<em>" + RegExp.$1 + "</em>");
	},
	/**
	 * very simple N-Triples parser
	 * @param {String} ntliteral	N-Triples string
	 * @return {Object}	RDF/JSON object generated from input nt
	 */
	ntparser: function(ntliteral){
		var rdf = {};
		ntliteral.split(/[\r\n]+/).forEach(function(statement){
			var m, s, p, ox;
			if((m = statement.match(/^\s*<(.+?)>\s*<(.+?)>\s*(.+)/)) ||
				(m = statement.match(/^\s*(_:.+?)\s<(.+?)>\s*(.+)/))
			){
				s = m[1];
				p = m[2];
				ox = m[3];
			}else return;
			if(!rdf[s]) rdf[s] = {};
			if(!rdf[s][p]) rdf[s][p] = [];
			if((m = ox.match(/^\s*<(.+?)>/))){
				rdf[s][p].push({"type": "uri", "value": m[1]});
			}else if((m = ox.match(/^\s*(_:[^\s]+)/))){
				rdf[s][p].push({"type": "bnode", "value": m[1]});
			}else if((m = ox.match(/^\s*"(.+)"\s*\.\s*(#.*)?$/))){
				rdf[s][p].push({"type": "literal", "value": this.str.uni_unescape(m[1])});
			}else if((m = ox.match(/^\s*"(.+)"(\@([^ ]+)|\^\^<(.+?)>)\s*\.\s*(#.*)?$/))){
				var literal = {"type": "literal", "value": this.str.uni_unescape(m[1])};
				if(m[3]) literal.lang = m[3];
				else if(m[4]) literal.datatype = m[4];
				rdf[s][p].push(literal);
			}else{
				m = ox.match(/^\s*"(.+)"(.+)?/);
				console.log("ill-formed literal", ox, m);
				rdf[s][p].push({"type": "literal", "value": this.str.uni_unescape(m[1])});
			}
		}, this);
		return rdf;
	},
	obj_flip: function(obj){
		return Object.entries(obj).reduce((acc, [key, value]) => {
			acc[value] = key;
			return acc;
		}, {});
	}
};
//title element and leader for main h2
Util.title = {
	//下位構造に分解2024-09-02
	h2obj: null,	//<h2> element node
	qres_h2: ["検索結果 (SPARQL)", "SPARQL query results"],
	update_h2: null,	//can override as function to assign own <h2>. to be called on tdescribe()
	update_sh2: null,	//same for tselect()
	h2_done: false,	//to check in tselect() if update_sh2() set own <h2>
	by_app: null,	//title preset by application 2024-10-21
	snorql_sfx: true,	//append 'Snorql' to the title
	/**
	 * setup proper HTML title element. also check if the query contains conut()
	 * @param {Object} app	calling method object
	 * @param {String} qtype	querty type DESCRIBE|SELECT|..
	 * @param {Object} sdobj	optional sq_formatter object | h2 element for describe
	 * @param {Boolean} test_countq_only	true if conut() query check only and not set title
	 * @return {Boolean}	true if the query contains conut()
	 */
	set: function(app, qtype, sdobj, test_countq_only){
		if(!Util.current_query){
			//this.current_query = this.example.textarea ? this.example.textarea.value : "";
			Util.current_query = Util.example.textarea ? Util.example.textarea.value : "";
		}
		var title, is_countq;
		if(qtype === "SELECT"){
			this.h2obj = Util.elts.res_div.querySelector("h2");
			title = this.tselect(app, is_countq, sdobj, test_countq_only);
		}else if(qtype === "DESCRIBE"){
			this.h2obj = sdobj;
			title = this.tdescribe(app, sdobj);
		}else title = qtype;
		if(title){
			document.title = title.replace(/<.*?>/g, "") + (
				this.snorql_sfx ? " - Snorql" + (Util.homelabel ? " for " + Util.homelabel : "") : ""
			);
			Util.map.refresh();
			document.documentElement.setAttribute("lang", Util.ualang==="ja" ? "ja" : "en");
		}
		
		return is_countq;	//return whether the query includes count() function for add_elabels
	},
	/**
	 * SELECTクエリのタイトル
	 * @param {Boolean} is_countq	set true if the query contains conut()
	 * @param {Object} sqfobj	sq_formatter object
	 * @param {Boolean} test_countq_only	true if conut() query check only and not set title
	 * @return {Text}	title
	 */
	tselect: function(app, is_countq, sqfobj, test_countq_only){
		if(this.update_sh2){
			//tdescribeでupdate_h2の後に追加SELECTするとき、独自h2を設定するならupdate_h2内でh2_doneをfalseにする。2024-10-22
			if(!this.h2_done) this.update_sh2(this.h2obj, app);
		}else{
			this.h2obj.innerText = this.qres_h2[Util.langidx] + ":";
		}
		if(this.by_app) return this.by_app;
		var matched = Util.current_query.match(/(SELECT .*?(count\(.*\))?,*?) ?(FROM|WHERE|\x7B)/i),
		title = matched ? matched[1] : "";
		is_countq = (matched && matched[2]);	//to be boolean ? "count:" : "";	//for count() query
		if(test_countq_only) return null;
		if(sqfobj){
			var rows = sqfobj._results,
			row = rows[0],
			vars = sqfobj._variables,
			vlabel, vlocal, tpfx, foundpos, i = 0;
			for(var v in row){
				if(row[v].type === "literal"){
					vlabel = vars[i] + "=" + Util.str.trim(row[v].value, 12, [10, 0]);
					foundpos = i;
					break;
				}else if(row[v].type === "uri" && !vlocal){
					var m = row[v].value.match(/[#\/]([^#\/]+)\/?$/);
					if(m) vlocal = vars[i] + "=" + Util.str.trim(m[1], 18, [6, 6]);
				}
				i++;
			}
			if((tpfx = (vlocal ? (vlocal + (vlabel ? " (" + vlabel + ")" : "")) : vlabel))){
				tpfx = "📃" + (is_countq ? "count:" : "") + tpfx + (rows.length > 1 ? " etc": "");	//📜📚📋📝
				title = tpfx + " by " + title;
			}
		}
		return title;
	},
	/**
	 * DESCRIBEクエリのタイトル
	 * @param {Object} app	calling method object
	 * @param {Object} h2obj	main h2 element
	 * @return {Text}	title
	 */
	tdescribe: function(app, h2obj){
		var title = this.by_app;
		if(!title){
			var qname = this.get_qname(app),
			leader = this.get_tdesc_leader(app),
			title_sfx = leader + Util.str.trim(qname, 50, [20, 20]);
			title = (app.title ? app.title + ": " : "") + title_sfx;
			this.description_microdata(app.uris.tgrsrc);//"✍" + 
			if(app.uris.img.length) this.set_twcards(app, app.uris.img, app.title || title_sfx);
			//use typedef for h2 leader corresponding to item type 2024-09-02
			//can customize <h2> by defining update_h2
			if(this.update_h2){
				this.h2_done = true;	//set this.h2_done false in update_h2 to set own h2 on more SELECT
				this.update_h2(h2obj, leader, app, qname);
			}
		}
		return title;
	},
	//override get_tdesc_leader() in order to make more complex leader 2024-09-02
	typedef: null,	//{je: {j to e mapping}, ej: {e to j mapping}} see yma
	tdesc_leader: null,	//will be set by 1st call of get_tdesc_leader()
	get_tdesc_leader: function(app){
		//can define complex leader, eg with typedef and app.rdftype
		if(!this.tdesc_leader) this.tdesc_leader = "Description of ";
		return this.tdesc_leader;
	},
	//find qname from DESCRIBE query
	get_qname: function(app){
		var qname,
		matched = Util.current_query.match(/DESCRIBE\s+([^ ]+)/i),
		m2 = matched ? matched[1].match(/^<(.*?)>/) : null;
		if(m2){
			if((qname = app.sq_formatter._toQName(m2[1]))) return qname;
			else return Util.uri.split(m2[1], true);
		}else if(matched) return matched;	//DESCRIBE chname:○○○などの形
		else return Util.current_query;
	},
	//testing microdata
	description_microdata: function (uri){
		var docelt = document.documentElement,
		aboutlink = Util.dom.element("link");
		docelt.setAttribute("itemscope", "");
		docelt.setAttribute("itemid", location.href);
		docelt.setAttribute("itemtype", "http://schema.org/WebPage");
		aboutlink.setAttribute("itemprop", "about");
		aboutlink.setAttribute("href", uri);
		document.head.appendChild(aboutlink);
		document.querySelector("title").setAttribute("itemprop", "name");
	},
	//set twitter cads elements in <head>. maybe useless since twitter seems not recognize generated content
	set_twcards: function(app, imguris, title){
		add_meta("property", "og:title", title);
		add_meta("name", "twitter:card", "summary");
		add_meta("name", "twitter:image:src", imguris[0]);
		
		function add_meta(prop, propv, contentv){
			var meta = Util.dom.element("meta");
			meta.setAttribute(prop, propv);
			meta.setAttribute("content", contentv);
			document.head.appendChild(meta);
		}
	}
};
//URI and URL manipulation utilities
Util.uri = {
	default_proxy: "",
	split: function(uri, local_only){
		var m = uri.match(/^(.+?[\/#])([^\/#]+)$/);
		return local_only ? (m ? m[2] : "") : (m ? [m[1], m[2]] : [uri, ""]);
	},
	qname2uri: function(qname, nsmap){
		var nslocal = qname.split(":");
		return nsmap[nslocal[0]] + nslocal[1];
	},
	use_proxy: function(){
		return Snorqldef.ldb ? this.default_proxy : "";
	},
	https_proxy: function(test_ua){
		if(test_ua){
			var cv = Util.ua_chrome;
			if(!cv || cv[1] < 84) return "";	//only Chrome 84 or greater forces https image source
		}
		return location.href.match(/^http:\/\/localhost/) ? "" : this.use_proxy();
	},
	http2https_proxy: function(url){
		return location.href.match(/^https:/) ? "" : (url.match(/^https:/) ? this.use_proxy() : "");
	},
	distiller: {
		get: "http://rdf.greggkellogg.net/distiller?command=serialize&output_format=rj&raw&",
		post: "",
		init: function(duri){
			//if(duri) this.post = test_proxy(duri);
			//this.get = test_proxy(this.get);
			if(duri) this.post = this.get = test_proxy(duri);
			else this.get = test_proxy(this.get);
			function test_proxy(turi){
				return (turi.substr(0, 5)==="http:" ? Util.uri.https_proxy() : "") + turi;
			}
		}
	},
	/*
	distiller: function(){
		return (this.dbase.substr(0, 5)==="http:" ? this.https_proxy() : "") + this.dbase;
		//return "/works/2014/pub/ld-browser?";
	},
	*/
	ntconverter: "https://rdf-translator.appspot.com/convert/detect/nt/",
	//find previous described item, if any 2024-09-02
	refitem: function(){
		var m, referrer = document.referrer;
		if(!referrer) return null;
		if((m = referrer.match(/describe=(http[^&]+)/))){
			return decodeURIComponent(m[1]);
		}else if((m = referrer.match(/query=DESCRIBE([^&]+)/))){
			var m2 = decodeURIComponent(m[1]).match(/<(.+)>/);
			return m2 ? m2[1] : null;
		}else return null;
	},
	
	////URLs
	//parses params provided by url fragment, e.g. http....#a=x&b=y to {a:x, b:y}
	parse_fragparam: function(){
		if(!location.hash) return {};
		var param = {};
		location.hash.substring(1).split("&").forEach(function(hv){
			var r = hv.split("=");
			if(r[1]) param[r[0]] = r[1];
		});
		return param;
	},
	lang_limit: [80, 150, 110, 96],
	lang_trim_offset: [[38, 36], [90, 50], [50, 42], [40, 42]],
	/**
	 * trim long URI for display purpose (override snorql simple default), called from snorql
	 * @param {DOMNode} elt	the element whose content to be the URI string
	 * @param {String} dispuri	URI to be displayed
	 * @param {Integer} numvars	number of select variables (more vars, shorter disp)
	 */
	url_disp: function(elt, dispuri, numvars){
		var limit = this.lang_limit[numvars] || this.lang_limit[0],
		offset = this.lang_trim_offset[numvars] || this.lang_trim_offset[0],
		len = dispuri.length;
		if(len < limit){
			elt.innerText = dispuri;
			return ;
		}
		elt.appendChild(Util.dom.text(dispuri.substr(0, offset[0])));
		if(offset[1]){
			elt.appendChild(exspn(offset[0], len - offset[1] - offset[0]));
			elt.appendChild(Util.dom.text(dispuri.substr(len - offset[1], offset[1])));
		}else{
			elt.appendChild(exspn(offset[0]));
		}
		function exspn(st, ed){
			var splitter = " ... ",
			trstr = ed ? dispuri.substr(st, ed) : dispuri.substr(st),
			span = Util.dom.element("span", splitter);
			span.className = "exspn";
			span.title = "expand \"" + trstr + "\"";
			span.addEventListener("click", function(ev){
				var o = ev.target;
				if(o.innerText === splitter){
					o.innerText = trstr;
					o.title = "collapse long uri";
					o.classList.add("expanded");
				}else{
					o.innerText = splitter;
					o.title = "expand \"" + trstr + "\"";
					o.classList.remove("expanded");
				}
				ev.stopPropagation();
				ev.preventDefault();
			});
			return span;
		}
		
	},
	/**
	 * link ctrl click modifier (override snorql simple default) 2021-01-31
	 * @param {DOMNode} node	the clicked element node
	 */
	url_ctrl_disp: function(node, ev){
		if(!ev.target.href || ev.target.classList.contains("prop")){
			//property name cell
			prompt("property URI", node.value);
		}else if(ev.target.href.match(/^\?describe=/)){
			//if node value to be described by sparql endpoint, show raw uri of the target
			prompt("value URI", node.value);
		}else{
			//if it is direct link, then show its description instead
			location.href = "?describe=" + encodeURIComponent(node.value);
		}
	}
};

//query example setter. provide examples in snoral_def.js
Util.example = {
	queries: [],
	ns: {},	//Snorqldef.example_ns, to be set by Util.init
	exdefs: null,	//Snorqldef.example, to be set by Util.init
	textarea: null,
	tadiv: null,
	spread_selector: null,	//set by init()
	spread_minw: 1100,
	explpat: new RegExp("^(.+?)" + (Util.ualang === "ja" ? "。" : "\\. ")),	//regex pat to divide label and explanatory comment
	/**
	 * prepare query example popup menu. called from snorql.start
	 * @param {String} textareaid	
	 * @param {Integer} presel	example # to be initially selected (zero base)
	 */
	prepare: function(textareaid, presel, eltclass){
		this.textarea = Util.dom.byid(textareaid);
		var tadiv = this.tadiv = this.textarea.parentNode;
		if(!this.exdefs) return null;
		if(!eltclass) eltclass = "example";
		var that = this,
		//selector_labels = Util.homedef.example_selector_label,
		selector_labels = Util.homedef ? Util.homedef.example_selector_label : null,
		legacy_labelkey = "label" + (Util.langidx === 1 ? "_en": ""),	//backward compat. use mlabel for new examples
		sel = Util.dom.element("select", "", {"class": eltclass});
		if(!selector_labels) selector_labels = ["― クエリ例 ―", "=== Query Examples ==="];
		add_option(selector_labels[Util.langidx], "");
		this.exdefs.forEach(function(ex, i){
			var prolog = "",
			label = ex.mlabel ? ex.mlabel[Util.langidx] : ex[legacy_labelkey];
			if(ex.ns) ex.ns.forEach(function(pfx){
				//if(this.ns[pfx]) prolog += "PREFIX " + pfx + ": <" + this.ns[pfx] + ">\n";
				if(this.ns[pfx]) prolog += this.nsdecl(this.ns, pfx);
			}, this);
			add_option(label, prolog + ex.query, i);
		}, this);
		sel.addEventListener("change", function(ev){Util.example.set_qe(ev.target);});
		//sel.addEventListener("change", function(ev){Util.example.set_qe(ev.target);});	//2024-03-06
		//position query example selector
		//if(CMEditor) CMEditor.options.lineWrapping = true;
		if(this.spread_selector){
			if(document.body.clientWidth > this.spread_minw){
				set_spread(tadiv, true);
				if(CMEditor) CMEditor.refresh();
			}
			window.addEventListener("resize", function(ev){
				if(document.body.clientWidth > that.spread_minw){
					if(!tadiv.classList.contains("spread")) set_spread(tadiv, true);
				}else{
					if(tadiv.classList.contains("spread")) set_spread(tadiv, false);
				}
				if(CMEditor) CMEditor.refresh();
			});
		}
		this.tadiv.appendChild(sel);
		//if(typeof(presel) !== "undefined") this.set_qe(presel + 1);
		if(presel !== null) this.set_qe(presel + 1);
		
		function add_option(label, query, i){
			var opt = Util.dom.element("option"),
			expl = label.match(that.explpat);
			if(expl){
				//if label has a delimiter (. or 。), set entire label to value attribute to use as explanatory coment 2021-11-14
				//opt.setAttribute("value", label);
				opt.setAttribute("title", label);
				label = expl[1];	//and use before the delimiter as select option label
			}
			opt.appendChild(Util.dom.text(label));
			if(i === presel) opt.setAttribute("selected", "selected");
			sel.appendChild(opt);
			that.queries.push(query);
		}
		//spread example selector 2021-02-27
		function set_spread(tadiv, to_set){
			if(to_set){
				//as open list
				tadiv.classList.add("spread");
				sel.setAttribute("size", 15);
			}else{
				//as popupmenu
				tadiv.classList.remove("spread");
				sel.setAttribute("size", 1);
			}
		}
	},
	/**
	 * set query example
	 * @param {Object|Number} tgi	clicked select options or index
	 */
	set_qe: function(tgi){
		var i, opv;
		switch(typeof(tgi)){
		case "number":
			i = tgi; break;
		case "string":
			i = Number(tgi); break;
		default:
			i = tgi.selectedIndex;
			opv = tgi[i].title || tgi[i].value;
		}
		if(i===0) return;
		this.update_qtarea(this.queries[i], opv);
	},
	update_qtarea: function(qtext, opv){
		//prepend explanatory comment 2021-11-14
		if(opv) qtext = Util.queries.ex_comment_mark + opv + "\n" + qtext;
		this.textarea.value = qtext;
		if(CMEditor){
			CMEditor.setValue(qtext);
			if(Util.more.submitbtn) Util.more.submitmode("SELECT");
		}
	},
	nsdecl: function(nsmap, pfx){
		return "PREFIX " + pfx + ": <" + nsmap[pfx] + ">\n";
	}
};

//query rewriter. to be called from snorql
Util.queries = {
	current_q: null,
	current_row: null,
	replace_template: null,
	maxres: 1000,
	sd_templ: {},	//Snorqldef.qtemplate will be set by Util.init()
	item_svars: ["cho", "s", "uri"],	//var names to be regarded as item subject
	vars: [],
	ex_comment_mark: "##",	//explanatory comment marker to add query which to be deleted on snorql.submitQuery
	exa_qparam: "_exa",	//query parameter var name to add level of aggregate query expansion
	exc_qparam: "_exc",	//query parameter var name to save explanatory comment for later use
	ex_comment: [	//explanatory comment to prepend expanded query in form text area
		//basic comment
		["元の集約クエリを自動的に展開したクエリです。", "Automatically expanded query from original aggregation query."],
		//more comments when level > 1
		["OPTIONAL句は適切ではない可能性もあります。", " OPTIONAL clause may not be appropriate."]
	],
	imgq_count: 0,	//counter to test if the result has actual image uri
	preamble_def: null,	//definition for extra query preamble
	describer_uri: "",	//usually empty i.e. self. set describer URI when used by external app
	/**
	 * generates a query link for a uri by replaceing current query, for aggregation query result.
	 * 集約型クエリ（変数にcountを含む）とき、集約キー変数の値URIリンクを、集約キー値検索クエリリンクに変換する。
	 * @param {String} uri	target uri
	 * @param {Boolean} as_literal	true if the aggregation key value is a literal, rather than uri
	 * @return {String}	query uri string
	 */
	replace_q: function(uri, as_literal){
		if(!this.current_q) this.current_q = Util.current_query || Util.example.textarea.value;
		if(this.replace_template === null) //replace_template will be re-used in this session
		try{
			var modifier, modvar = [],	//solution modifier variables
			solabel = this.sd_templ.solabel || "?label",	//label var used in solution list
			condlabel = this.sd_templ.condlabel || "?label ; ",	//label part used in query condition
			exa_level = 1;	//level of aggregate expansion to be added as a url parameter
			//find key and count vars
			this.replace_template = this.current_q
				.replace(/\s*GROUP BY(.*)(?:\s*ORDER BY[^\n]*)?/i, " LIMIT " + this.maxres);
				//.replace(/\s*GROUP BY(.*)(})?$/i, " LIMIT " + this.maxres + RegExp.$2);
			if((modifier = RegExp.$1)){
				//in case of HAVING query, do not expand key 2021-06-25 -> removed in favor of sub query 2022-12-01
				//save modifier vars for OPTIONAL test 2021-10-31
				modifier.split(/[^\w\d\?]/).forEach(function(md){
					if(md.substr(0, 1)==="?" && modvar.indexOf(md.substr(1)) === -1) modvar.push(md.substr(1));
				});
			}
			if(this.replace_template.match(/SELECT\s+.*SELECT/is)){
				//multiple SELECT means sub query 2022-11-30
				this.replace_template = this.parse_subquery(this.replace_template);
			}

			//var is_having = (RegExp.$1 && RegExp.$1.match(/having/i)) ? true : false;
			this.replace_template = this.replace_template
				//removed DISTINCT from replaced SELECT clause 2022-12-01
				.replace(/SELECT\s+(distinct )?\?(.+)\(count\(.*?\?(\w+)\) as \?count\)/i, "SELECT __$3 " + solabel);
			var vkey = RegExp.$2,	//var of aggrigation key (supposed to be)
			vcount = RegExp.$3,	//var of count()
			v1 = vkey.split(' ');	//in case other vars found btw 1st var and count(var) 2020-06-18
			if(v1.length > 1) vkey = v1[0];
			//var vkreplace = is_having ? "?" + vkey : "";	//keep vkey in query if HAVING 2021-06-25 ＠＠tentative
			//remove label query for the key variable
			this.replace_template = this.replace_template
				.replace(new RegExp("\\s*\\?" + vkey + " +rdfs:label +\\?(\\w+) *;?"), "");
			var volabel = RegExp.$1 || null;	//variable's object (is) label
			//rewrite key var as acutual uri, and count var as subject
			this.replace_template = this.replace_template
				.replace(new RegExp("\\?" + vkey + "\\b", "g"), "%uri%")	//key var to be replaced each uri
				.replace(new RegExp("\\?" + vcount + "(\\s*[;\\.])", "g"), "__" + vcount + "$1")	//avoid adding rdfs:label to the obj var
				.replace(new RegExp("(\\?" + vcount + "\\b)"), "$1 rdfs:label " + condlabel)	//count var to condition label
				.replace(new RegExp("__" + vcount, "g"), "?" + vcount)	//restore temporarily saved count var
				.replace(new RegExp("__vkey", "g"), "?" + vkey)	//restore temporarily saved key var
				.replace(new RegExp(";\\s*([;\\.])", "g"), "$1")	//remove unnecessary semicolons
				.replace(new RegExp("\\.\\s*[;\\.]", "g"), ".")	//remove redundant periods
				.replace(new RegExp("\\s*VALUES.*?{.+?}\\n?", "i"), "")	//remove VALUES clause 2021-11-16
				.replace(/\(sample\((.*?)\) as.*?\)/, "$1");	//in case include sample image in aggr query 2019-12-12
			//remove var for key var label if exists
			if(volabel) this.replace_template = this.replace_template
				.replace(new RegExp("(SELECT.+)\\?" + volabel + " (.*WHERE)"), "$1$2")
				.replace(new RegExp("FILTER[^\\?]+\\?" + volabel + "\\)?[^\\)]+\\)", "i"), "")
				.replace(new RegExp("\\s*FILTER not exists *{\\s*}", "i"), "");
			if(this.replace_template.match(/(optional\s*({[^}]*\\?%uri%.*?}))/i)){
				//%uri% within OPTIONAL may cause very long proc time for expanded queries 2021-10-25
				this.replace_template = this.replace_template.replace(RegExp.$1, RegExp.$2);
				exa_level = 2;
			}
			if(modvar.length){
				//for solution modifier vars
				var opreg = new RegExp("(OPTIONAL\\s*({[^}]*\\?(" + modvar.join("|") + ").*?}))", "i");
				if(this.replace_template.match(opreg)){
					//if one of them appeares within OPTIONAL, switch replacement on the existence of it (see bellow)
					this.opt_modvar = RegExp.$3;	//the modifier var found within OPTIONAL
					this.replace_template = this.replace_template.replace(RegExp.$1, "%#OPTIONAL#% " + RegExp.$2);;
				}
			}
			//add label for having var 2021-06-25
			/*
			if(is_having && !this.replace_template.match(/SELECT .*\\?label.*WHERE/i)){
				this.replace_template = this.replace_template
				.replace(/WHERE/i, "?label WHERE")
				.replace(/([^\s])\s*LIMIT/, "\t?" + vcount + " rdfs:label ?label\n$1 LIMIT");
			}
			*/
			//additional options / filters
			//if key is ndc try to add special NDC-LD query option
			if(vkey === "ndc") this.replace_ndcq();
			//if the count variable is cho or s or uri, then add optional image query
			else if(this.item_svars.includes(vcount)) this.replace_imgq(vcount);
			//if the count var is "provider", then make it count query again with the provider as the key
			else if(vcount === "provider") this.replace_providerq(vcount, solabel, condlabel);
			if(as_literal){
				//in case aggregation key is a literal variable
				this.replace_template = this.replace_template
				//.replace(/\?label \?label/, "?label")
				.replace("?label ?label", "?label")
				.replace(/; ?rdfs:label \?label/, "")
				.replace(/FILTER ?\(?str(starts|ends)\(.*?\)\)?\s*\.?\n?/i, "\n");
			}
		//console.log(this.replace_template, this.replace_template.match(/^\s*(OPTIONAL{})\s*/i),this.replace_template.match(/\s*(OPTIONAL{})\s*/i));
			this.replace_template = this.replace_template.
				replace(/\s*OPTIONAL{}/i, "");	//2022-11-30
				//＠＠maybe add DISTINCT in some case?
		//console.log(this.replace_template);
			//this.replace_template = ex_comment + "\n" + this.replace_template;
		}catch(e){
			console.log("query replace template failed", e);
			this.replace_template = false;
		}
		//in case template failed, simply return the uri
		else if(this.replace_template === false) return uri;
		else if(this.replace_template === "__URI") return this.describer_uri + "?describe=" + uri;
		var encl = as_literal ? ['"', '"'] : ["<", ">"],
		query = this.replace_template.replace(/%uri%/g, encl[0] + uri + encl[1]);
		if(this.opt_modvar){
			//if a modifier var found within OPTIONAL, the clause to be mandatory if it bound, otherwise must not exist. 2021-10-31
			query = query.replace(/%#OPTIONAL#% /, this.current_row[this.opt_modvar] ? "" : "FILTER NOT EXISTS ");
		}
		return "?query=" + encodeURIComponent(query) + "&" + this.exa_qparam + "=" + exa_level;
	},
	/**
	 * analyzes sub query and reconstructs template. experimental 2022-11-30
	 * @param {String} templ	replace_template
	 * @return {String}	reconstructed replace_template
	 */
	parse_subquery: function(templ){
		var qlines = [], vars = [], kcv = [], qclose, m;
		//test for all lines in query to find select vars
		templ.split(/\n/).forEach(function(l){
			if((m = l.match(/SELECT\s+(.+)(from\s*<.?>)?/i))) find_vars(m[1]);	//test select variables
			else if((m = l.match(/( LIMIT \d+|^\s+}+$)/))) qclose = m[1];	//consider closing if found LIMIT
			else if(!l.match(/(ORDER BY)/i) && !qclose) qlines.push(l);	//otherwise query body except ORDER BY line
			//＠＠↑&& !qclose 2023-02-08
		});
		//reconstruct query with single SELECT and key, count variables
		return "SELECT " + kcv.join(" ") + " WHERE {\n" + qlines.join("\n") + "\n}" + qclose;
		
		//find key and count variables
		function find_vars(str){
			var subm;
			if((subm = str.match(/\(count\(.*?\?(\w+)\) as \?(\w+)\)/i))){
				kcv.push(subm[0]);
			}
			str.split(/\s+/).forEach(function(token){
				if((subm = token.match(/^(\?(\w+))/)) &&
					!vars.includes(subm[1])
				){
					vars.push(subm[1]);
					if(vars.length === 1){
						kcv.unshift(subm[1]);
					}
				}
			});
		}
	},
	/**
	 * add optional image query clause to teh replace_template
	 * @param {String} vsubj	variable name to be used as a subject
	 */
	replace_imgq: function(vsubj){
		var im = this.replace_template.match(/schema:image\s(\?\w+)/),
		where_re = new RegExp("((FROM|WHERE\\s*{))", "i");
		if(im){
			//in case original query has image part
			//and not has ?image in select variables 2019-12-12
			if(! this.replace_template.match(new RegExp("SELECT .*\\" + im[1] + " .*WHERE\\s*{", "i")))
			this.replace_template = this.replace_template
			.replace(new RegExp("\\(sample\\(\\"+ im[1] + "\\) as .+?\\)\\s*"), "")
			.replace(where_re, im[1] + " $1");
		}else if(this.sd_templ.filter){
			this.replace_template = this.replace_template
			.replace(new RegExp("}\\s*LIMIT"), "\t" + this.sd_templ.filter + "\n} LIMIT");
		}else{
			//otherwise
			this.replace_template = this.replace_template
			.replace(where_re, "?image $1")
			.replace(new RegExp("}\\s*LIMIT"), "\tOPTIONAL {?" + vsubj + " schema:image ?image}\n} LIMIT");
		}
	},
	/**
	 * special treatment for provider query = meke it as a count query rather than description of the provider
	 * @param {String} vprvdr	var name of a provider
	 * @param {String} solabel	var names of labels in solution
	 * @param {String} condlabel	labels in query condition
	 */
	replace_providerq: function(vprvdr, solabel, condlabel){
		return;	//no-op without JPS endpoint
	},
	/**
	 * add special NDC-LD query option if 1st var is ndc. only valid for JPS compatible endpoint
	 */
	replace_ndcq: function(){
		if(!Util.is_jpscompat) return;
		this.replace_template = this.replace_template
		.replace(/\?clabel/, "(sample(?creator) as ?creator) ?date")
		.replace(/\t*\?what \(skos:closeMatch\|skos:broaderMatch\).*?\n/, "")
		.replace(/\t*FILTER.*?ndc9#.*?\n/, "")
		.replace(/%uri% a .*ndcvocab.*?;\s+skos:broader.*?;\n/, "%uri%")
		.replace(/(OPTIONAL ?{ ?)?%uri%\s+rdfs:label \?clabel( ?\.? ?})?/, "OPTIONAL{?cho schema:creator/rdfs:label ?creator}\n\tOPTIONAL{?cho schema:datePublished ?date}")
		.replace(/LIMIT/, " ORDER BY desc(?date) LIMIT");
	},
	/**
	 * set image var td content. called from SPARQLResultFormatter._getLinkMaker.
	 * クエリ変数名が(thumb(nail)?|image)であるとき、結果表示セルを画像にし、主語記述リンク（descuri）を設定する。クエリ結果テーブルに他の値とともに画像が表示され、画像をクリックすると画像自身ではなくそのレコードの記述が表示されることになる（多くの場合、直感に反しない挙動）。画像のURIはツールチップとして表示される。
	 * @param {String} uri	URI of the image
	 * @param {String} descuri	describer URI for the subject item (set by SPARQLResultFormatter._uri_describer)
	 */
	image_q: function(uri, descuri, utype){
		var img = Util.dom.element("img", "", {
			"src": uri.replace(/(ogiNikki\/.*?)\/0001.jpg/, "$1/0004.jpg"),
			"alt": uri,	//URI is the actual value of the result sets. alt makes it possible for users to copy the value
			"class": "thumb"
		});
		Util.img.on_event(img, {w:50});
		this.imgq_count++;
		if(descuri){
			//if item uri (i.e. ?s, ?uri, ?cho) found in SPARQLResultFormatter._formatURI
			//make thumbnail click to load the description, rather than image itself
			var a = Util.dom.element("a", "", {"href": descuri, "title": this.image_q_label(uri, utype)});
			a.appendChild(img);
			return a;
		}else{
			//no link, only shows the thumbnail. title attr for tooltip. also alt (see above) makes value copy possible
			img.title = uri;
			return img;
		}
	},
	image_q_label: function(uri, utype){
		return "link to the item " + (utype || "description") + ".\nimage = " + uri;
	},
	/**
	 * expand literal aggregation key, e.g. {?s schema:description ?key filter strstarts(?key, "format")} group by ?key
	 * 集約型クエリでキー変数がリテラル値である時、ctrl+clickでreplace_qと同じ形の集約キー値検索クエリが使えるようにする。
	 * @param {DOMNode} elt	element to add pseudo link
	 * @param {String} val	value of the literal variable
	 */
	add_pseudo_qlink: function(elt, val){
		var q = this.replace_q(val, true);
		elt.addEventListener("click", function(ev){
			if(ev.getModifierState("Control")){
				location.href = q;
				ev.preventDefault();
				return false;
			}
		});
		elt.classList.add("pseudoquery");
		elt.title = "ctrl+click to expand query";
	},
	/**
	 * set explanatory comment for expanded aggregate query, called from snorql.set_qform_text() 2021-11-14
	 * @param {String} qtext	original query from url parameter
	 * @param {Object} qparam	url query parameters
	 * @return {String}	query text to set in form text area
	 */
	set_ex_comment: function(qtext, qparam){
		var level;
		if(!(level = qparam[this.exa_qparam] ?? null)) return qtext;
		var lindex = Util.ualang === "ja" ? 0 : 1,
		ex_cmt = this.ex_comment_mark + this.ex_comment[0][lindex];
		if(level > 1) ex_cmt += this.ex_comment[level - 1][lindex];
		return ex_cmt + "\n" + qtext;
	},
	//delete explanatory comment on submit, called from snorql.submitQuery()
	trim_ex_comment: function(qtext){
		qtext = qtext.replace(new RegExp("^" + this.ex_comment_mark + "(.*?)\n"), "");
		/*
		if(RegExp.$1){
			//save explanatory comment as a url query param for later use
			var exc = RegExp.$1,
			exm = exc.match(Util.example.explpat);
			this.exc_paramfld.value = exm ? exm[1] : exc;
		}
		*/
		return qtext;
	},
	//prepare form filed to store explanatory comment on submit (to add a url param). maybe called from init() in future 2021-11-14
	prepare_exc_fld: function(qform){
		var aoelt = qform.actualoutput,
		tg = aoelt ? aoelt.parentNode : qform,
		fld = Util.dom.element("input", "", {"type": "hidden", "name": this.exc_qparam});
		tg.appendChild(fld);
		this.exc_paramfld = fld;
	},
	/**
	 * virtuoso specific preamble
	 * @param {String} query	query string in question
	 * @param {String} qtype	query type = DESCRIBE|SELECT
	 * @param {Boolean} is_virtuoso	true if the endpoint uses Virtuoso
	 */
	preamble: function(query, qtype, is_virtuoso){
		//convert DESCRIBE when endpoint does not support it. 2026-02-08
		if(qtype === "DESCRIBE"){
			var m, dac;
			if((dac = Snorqldef.home?.describe_as_construct) || Snorqldef.home?.describe_as_select){
				m = query.match(/\bDESCRIBE\s+(<[^>]+>)/i);
				if(m) query = query.replace(/\bDESCRIBE\s+<[^>]+>/i, dac ?
					"CONSTRUCT { " + m[1] + " ?p ?o } WHERE { " + m[1] + " ?p ?o }" :
					"SELECT ("+m[1]+" AS ?s) ?p ?o WHERE { " + m[1] + " ?p ?o }");
			}
		}
		//Virtuoso-specific define directives only for actual Virtuoso endpoints. 2026-02-08
		if(Snorqldef.home?.endpoint_type !== "virtuoso") return query;
		var exclude = "";
		if(Snorqldef?.exclude_graphs) define_exclude(Snorqldef.exclude_graphs);	//2025-06-06 Snorqldefで除外グラフ追加;
		if(qtype === "DESCRIBE"){
			query = exclude + query;
			if(is_virtuoso !== "default")	//which uses default describe mode, ie get incoming triples but no CBD
			query = "define sql:describe-mode \"CBD\"\n" + query;
			var def = this.preamble_def;
			if(def){
				//条件がtrueでurlkeyがある、もしくは条件がfalseでurlkeyがない場合に、指定値をクエリの前に加える。2022-12-19
				if(def.condition === Util.uqparam.hasOwnProperty(def.urlkey)) query = def.value + "\n" + query;
			}
		}else if(qtype === "SELECT"){
			if(query.match(/SELECT \?type \(count.*\)/i)) define_exclude([
				//"http://www.w3.org/2002/07/owl#",
				//"http://www.w3.org/ns/ldp#",
				"http://www.openlinksw.com/schemas/virtrdf#"
			]);
			query = exclude + query;
		}
		return query;
		
		function define_exclude(uris){
			
			uris.forEach(function(uri){
				exclude += "define input:default-graph-exclude <" + uri + ">\n";
			});
		}
	},
	//have fun!
	count_q: function(){
		var current_q = CMEditor.getValue();
		CMEditor.setValue(current_q.
			replace(new RegExp("^" + this.ex_comment_mark + ".+?\n"), "").
			replace(/SELECT (DISTINCT )?(\?\w+) .*WHERE/i, "SELECT ?key (count($1$2) as ?count) WHERE").
			replace(/\?(cho|s) rdfs:label \?label/, "?$1 schema:creator ?key").
			replace(/\s*OPTIONAL.*\n/ig, "\n").
			replace(/}\s*(LIMIT \d+|$)/i, "} GROUP BY ?key ORDER BY desc(?count)")
		);
	},
	add_countq: function(){
		var qtx = document.getElementById("querytext");
		if(!qtx) return;
		var trigger = Util.dom.element("span", "🕸", {"class": "strigger", "title": "count query"});
		trigger.onclick = function(){Util.queries.count_q();};
		qtx.parentNode.appendChild(trigger);
	}
};

///add map w/ Leaflet
Util.map = {
	mymaps: [],
	def: null,
	linkd: null,
	geohashp: null,
	/**
	 * initialize map options. called from Util.init
	 */
	init: function(){
		this.set_map_def();
		//Util.ldb = Snorqldef.ldb
		if(Util.ldb){
			this.linkd = Util.ldb.mapd || "openstreetmap.org";
			this.geohashp = Util.ldb.geohash_pat;
			//used by SPARQLSelectTableFormatter.gen_geomap_ctrl 2023-01-11
			if(Util.ldb.geo_vcand) this.clust.geo_vcand = Util.ldb.geo_vcand;
		}
	},
	/**
	 * setup map template and other parameters
	 * @param {Boolean} use_pale	use pale map for cluster
	 */
	set_map_def: function(use_pale){
		var useidx;
		if(Util.ldb){
			var mapd = Util.ldb.mapd || null;
			useidx = use_pale ? Util.ldb.map_pale || mapd : mapd;
			//useidx = use_pale ? "pale.maps.gsi.go.jp" || mapd : mapd;;
		}
		this.def = useidx ? Util.ldb.maps[useidx] : {
			template:  ["https://{s}.tile.osm.org/{z}/{x}/{y}.png",
				"https://{s}.tile.osm.org/{z}/{x}/{y}.png"],
			lp: "qparam",
			fillopc: 0.15,
			attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a>'
		};
	},
	/**
	 * setup leaflet map. zoom level is determined by the length and value pattern of covering area geohash
	 * Leaflet地図の設定。ズームレベルをwithinhashの桁数およびパターンで決定する。geohashが与えられなければデフォルト値。
	 * @param {DOMNode} tgobj	element to append a map
	 * @param {Number} lat	latitude of the location
	 * @param {Object} po	RDF/JSON property-object of geo info to find longitude value
	 * @param {Object} ns	namespace pfx-url map object
	 * @param {String} rdftype	rdf:type of the described item
	 * @param {String} withinhash	geohash of the area that covers the location
	 * @param {String} selfhash	geohash of the location
	 * @param {String} longprop	property to get wgs84 longitude 2022-08-21
	 */
	setup: function(tgobj, lat, po, ns, rdftype, withinhash, selfhash, longprop){
		//requires Leaflet
		if(!window.L) return false;
		if(!this.geohashp) this.geohashp = {
			home: new RegExp("^(w[uvz]|wy[h-z]|x[hjnpr]|z0[hj]|z2)"),	//japan
			dense: new RegExp("^xn7(6[c-u]|7[3-9a-j])"),	//tokyo
			sparse: new RegExp("^x(ps|xn)$")
		};
		var long,
		zlevel = 10,	//zoom level. final zlevel is determined by geohash if provided
		use_pointmarker = false,
		mapdiv = Util.dom.element("div"),
		precision = withinhash ? withinhash.length : 7,	//geohash length corresponds to precision (the shorter, the wider area)
		testhash = withinhash || selfhash || "",	//geohash to test against geohashp patterns
		in_homearea = testhash.match(this.geohashp.home) ? true : false;	//2021-01-27
		if(lat){
			long = this.getval(po, longprop || ns.schema + "longitude");
		}else{
			//if setup is triggerd via gerCoveredBy, lat value is null
			lat = po.lat[0].value;
			long = po.long[0].value;
			if(precision > 5) precision = 5;	//set the location precision lower than actual location precision (7)
		}
		//// precision and zlevel test, because OSM zoom level's step is different from geohash length step
		zlevel = precision > 4 ? precision + 4 : //zlevel for loc within xn75h (prec=5) is 9
		(precision === 4 ? 9 : 	//zlevel for loc within xn75 (prec=4) is also 9
			(precision === 3 ? 6 : 	//zlevel for loc within xn7 (prec=3) is 6	//same as: precision >= 3 ? precision + 3
				precision + 2)	//zlevel for loc within xn (prec=2) is 4
		);
		if(precision >= 6 && testhash.match(this.geohashp.dense)) zlevel += 2;
		else if(testhash.match(this.geohashp.sparse)) zlevel--;
		else if(!in_homearea){
			if(precision < 6) zlevel --;
			if(zlevel === 8) zlevel = 7;	//city level
		}
		//use point marker for specific location
		if(zlevel > 6) use_pointmarker = true;
		//console.log(withinhash, zlevel, this.linkd, in_homearea);
		//setup map container elements and add to DOM tree
		tgobj.insertBefore(mapdiv, tgobj.firstChild);
		tgobj.classList.add("map");
		tgobj.previousSibling.classList.add("maplabel");
		
		////Leaflet map
		var mymap = L.map(mapdiv, {center: [lat, long], zoom: zlevel, zoomControl: false}),
		link = this.set_dlink(lat, long, zlevel),
		marker;
		L.tileLayer(this.def.template[Util.langidx], {
			attribution: this.def.attribution
		}).addTo(mymap);
		if(use_pointmarker) marker = L.marker([lat, long]);
		else{
			//if not use pointmarker (i.e. vague area), draw a circle around the area
			var rad = zlevel > 5 ? 1400000 : (zlevel > 3 ? 2600000 : 
				(zlevel > 1 ? (withinhash === "xn" ? 2800000 : 1800000) : 800000));
			marker = L.circle([lat, long], {stroke: false, fillColor: "blue", fillOpacity: this.def.fillopc, radius: rad / (zlevel*zlevel) });
			//console.log(precision, zlevel, rad, this.def);
		}
		marker.addEventListener("click", function(){location.href = link;});
		marker.addTo(mymap);
		this.mymaps.push(mymap);
	},
	//prepare map zoom link to destination
	set_dlink: function(lat, long, zlevel){
		var dlink = "https://" + this.linkd,
		zoom = (zlevel === 6) ? 8 : zlevel + 1;
		if(this.def.lp === "qparam"){
			dlink += "/?mlat=" + lat + "&mlon=" + long + "&zoom=" + zoom;
		}else{
			dlink += "/#" + zoom + "/" + lat + "/" + long;
		}
		return dlink;
	},
	//get one value of the object(s) of the property 
	getval: function(po, prop){
		var o = po[prop];
		return o ? o[0].value : null;
	},
	//need refresh for late appended map
	refresh: function(){
		if(this.mymaps.length) this.mymaps.forEach(function(m){m.invalidateSize();});
	},
	//calculates geohash boundary area (for future use)
	geohash_bounds: function (myhash) {
		const base32 = '0123456789bcdefghjkmnpqrstuvwxyz';
		var evenBit = true, 
		latMin =  -90, latMax =	 90,
		lonMin = -180, lonMax = 180;
		for(var i=0; i<myhash.length; i++) {
			var chr = myhash.charAt(i),
			idx = base32.indexOf(chr);
			if(idx === -1) throw new Error('Invalid geohash');
			for(var n=4; n>=0; n--) {
				var bitN = idx >> n & 1;
				if(evenBit) {
					var lonMid = (lonMin+lonMax) / 2;
					if(bitN === 1) lonMin = lonMid;
					else lonMax = lonMid;
				}else{
					var latMid = (latMin+latMax) / 2;
					if (bitN === 1) latMin = latMid;
					else latMax = latMid;
				}
				evenBit = !evenBit;
			}
		}
		var latc = (latMin + latMax)/2,
		lonc = (lonMin + lonMax)/2;
		latc = latc.toFixed(Math.floor(2-Math.log(latMax-latMin)/Math.LN10));
		lonc = lonc.toFixed(Math.floor(2-Math.log(lonMax-lonMin)/Math.LN10));
		return {bounds :[[latMin, lonMin], [latMax, lonMax]], center: [latc, lonc]};
	},
	//cluster map from query results with geo properties 2023-01-09
	clust: {
		geo_vcand: {
			//possible query variables for map markers
			//can be overriden by Snorqldef.ldb.geo_vcand
			"lat": ["lat", "latitude"],
			"lon": ["lon", "long", "longitude"],
			"label": ["label", "name"],
			"img": ["image", "img", "thumb", "thumbnail"],
			"link": ["cho", "s", "url", "link"],
		},
		lfbase: "https://unpkg.com/leaflet.markercluster@1.4.1/dist/",	//latest version as of 2023-01-11
		scrpt: "leaflet.markercluster.js",
		css: "MarkerCluster.css",
		defcss: "MarkerCluster.Default.css",
		leader: "⯎ ",
		mapchar: "🗾 ",
		coords: [],	//array of [lat, long]
		defs: [],	//array of optional vars
		mapdiv: null,	//div element to hold a map
		pelt: null,	//parent element of map div
		mapheight: 0,
		has_img: false,
		/**
		 * load cluster script and setup array for markers (coords, label, image, link)
		 * @param {Array} binds	SPARQL results set
		 * @param {Object} vnmap	variable name mapping object
		 * @param {DOMNode} table	<table> element of query results
		 * @return {DOMNode}	controller element to show/hide map
		 */
		prepare: function(binds, vnmap, table){
			var that = this,
			map_ctrl = Util.dom.element("span", this.leader + "preparing " + this.mapchar, {"class": "switcher"}),
			//load cluster map script and style sheets
			dhead = document.querySelector("head"),
			lscript = Util.dom.element("script", "", {"src": this.lfbase + this.scrpt}),
			opvars = [];	//optional variables
			dhead.appendChild(lscript);
			dhead.appendChild(Util.dom.element("link", "", {"rel": "stylesheet", "href": this.lfbase + this.css}));
			dhead.appendChild(Util.dom.element("link", "", {"rel": "stylesheet", "href": this.lfbase + this.defcss}));
			map_ctrl.style.opacity = 0.2;
			map_ctrl.style.cursor = "default";
			map_ctrl.title = "show map";
			lscript.onload = function(){
				//wait until cluster script loaded
				map_ctrl.style.opacity = 1;
			};
			this.pelt = table;
			["label", "img", "link"].forEach(function(vn){if(vnmap[vn]) opvars.push(vn);});
			this.has_img = opvars.includes("img") ? true : false;
			
			//setup data for markers
			binds.forEach(function(r){
				if(!r[vnmap.lat]) return;
				var lat = r[vnmap.lat].value,
				lon = r[vnmap.lon].value;
				if(isNaN(lat) || isNaN(lon)) return;
				this.coords.push([lat, lon]);
				var def = {};
				opvars.forEach(function(vs){if(r[vnmap[vs]]) def[vs] = r[vnmap[vs]].value;});
				this.defs.push(def);
			}, this);
			if(this.coords.length === 0){
				console.warn("no valid lat/long found");
				return null;
			}
			map_ctrl.style.cursor = "pointer";
			map_ctrl.innerText = that.leader + "show " + that.mapchar;
			map_ctrl.addEventListener("click", function(ev){
				that.show_hide(ev.target);
			}, false);
			return map_ctrl;
		},
		//toggle map
		show_hide: function(ctrl){
			if(ctrl.style.opacity < 1) return;	//script not ready
			if(!this.mapdiv) this.genmap();
			if(this.mapdiv.style.display === "block"){
				this.mapdiv.style.display = "none";
				ctrl.innerText = this.leader + "show " + this.mapchar;
				ctrl.title = "show map";
				this.pelt.style.height = "";
				this.pelt.classList.remove("map");
			}else{
				this.mapdiv.style.display = "block";
				ctrl.innerText = this.leader + "hide " + this.mapchar;
				ctrl.title = "hide map";
				this.pelt.style.height = this.mapheight + "px";
				this.pelt.classList.add("map");
			}
		},
		//generate map and markers
		genmap: function(){
			Util.map.set_map_def(true);	//use pale map
			//setup container
			this.mapdiv = Util.dom.element("div", "", {"class": "clmap"});
			this.set_pos();
			document.querySelector("#result div").insertBefore(this.mapdiv, this.pelt);
			
			//init map and params
			var that = this,
			mymap = L.map(this.mapdiv),
			bounds = new L.LatLngBounds(this.coords),
			markers = L.markerClusterGroup({maxClusterRadius: 50}),
			//switch bindPopup func on image var: maxWidth: "auto" ensures no style:width on leaflet-popup-content
			bind_pop = this.has_img ? function(m, v){m.bindPopup(v, {maxWidth:"auto"});} : function(m, v){m.bindPopup(v);};
			mymap.fitBounds(bounds);
			L.tileLayer(Util.map.def.template[Util.langidx], {
				attribution: Util.map.def.attribution
			}).addTo(mymap);
			
			//prepare markers
			this.coords.forEach(function(coord, i){
				var marker = L.marker(coord),
				gs = this.defs[i],
				pup = (gs.img ? "<img src=\"" + gs.img +"\"/><br/>" : "") + gs.label;
				if(gs.link) pup = "<a href='" + gs.link + "'>" + pup + "</a>";	// target='_new'
				//marker.bindPopup(pup);
				bind_pop(marker, pup); //depends on whether image var presents
				markers.addLayer(marker);
			}, this);
			mymap.addLayer(markers);
			
			//misc handling
			window.addEventListener("resize", function(){that.set_pos(); });
			//if has images, take care of wrong marker position on popup
			if(this.has_img) mymap.addEventListener("popupopen", this.marker_adjuster);
		},
		//in some cases, leaflet fails to update marker position (e.g. on JPS)...
		marker_adjuster: function(ev){
			var popup = ev.popup;
			popup._contentNode.querySelector("img").addEventListener("load", function(e){
				var pc = popup._container;
				if(pc.clientWidth > popup._containerWidth){
					//in case popup._containerWidth set to smaller abs in leaflet _updatePosition() due to odd behavior in _updateContent(), i.e. when it updates innerHTML of the container, its size is set as a box without image loaded. Hence too small _containerWidth, resulting in smaller negative left offset.
					var pcleft = -(pc.clientWidth >> 1); //-Math.round(pc.clientWidth / 2) in leaflet _updatePosition()
					pc.style.left = pcleft + "px";	//negative offset
					popup._containerWidth = pc.clientWidth;	//maybe set to wrong val again in updatePosition()...
					popup._containerLeft = pcleft;
				}
			});
		},
		//initial set map div position, as well as reset position on resize
		set_pos: function(){
			var prect = this.pelt.getBoundingClientRect();
			this.mapheight = window.innerHeight - (prect.top + window.pageYOffset) - 2;
			this.mapdiv.style.width = prect.width + "px";
			this.mapdiv.style.height = this.mapheight + "px";
		}
	}
};
Util.img = {
	//replacement image on error (not found)
	on_event: function(imgelt, opt){
		var nfimg = this.gen_icon(opt.which, opt.w, opt.h || opt.w),
		https_proxy = Util.uri.https_proxy(true);
		//if(Snorqldef.img_extra) Snorqldef.img_extra(opt, imgelt.src);	//add extra option for image error handling
		imgelt.addEventListener("error", function(ev){
			if(this.getAttribute("data-org-src")){
				//if notfound image has a problem, throw an error to prevent loop
				throw new Error("replacement image " + nfimg + " not valid");
			}else if(!opt.recover || this.src === opt.recover){
				if(this.src.match(/^http:/) && https_proxy){
					this.src = https_proxy + this.src;
				}else{
					//if opt.recover is not provided, or recover image not found
					this.setAttribute("data-org-src", this.src);
					this.classList.add("still");
					this.title = "image not found";
					this.src = nfimg;
					this.setAttribute("alt", "*" + this.getAttribute("alt"));
				}
			}else if(this.src.match(/^http:/) && https_proxy){
				this.src = https_proxy + this.src;
			}else if(opt.recover){
				//if opt.recover is provided, try it first
				this.src = opt.recover;
			}else{
				console.error("under specified error option", opt);
			}
		});
		imgelt.addEventListener("load", function(ev){
			var fig = this.parentNode;
			if(this.naturalWidth > 200 || this.naturalHeight > 300){ 
				if(!fig.classList.contains("still")){
					imgelt.addEventListener("click", function(evt){
						if(fig.classList.contains("zoomed")) fig.classList.remove("zoomed");
						else fig.classList.add("zoomed");
						evt.stopPropagation();
					});
					/*
					document.body.addEventListener("click", function(ev){
						if(fig.classList.contains("zoomed")) fig.classList.remove("zoomed");
					});
					*/
				}
			}else fig.classList.add("still");
		});
	},
	//brightness control 2021-02-16
	range_ctrl: function(img){
		var ctrl = Util.dom.element("div", "", {"title": "set brightness", "class": "ctrl"}),
		switcher = Util.dom.element("span", "☼"),	//☼◐
			slider = Util.dom.element("input", "", {
			"type": "range",
			"min": 0,
			"max": 200,
			"value": 100,
			"style": "display: none"
			});
		ctrl.appendChild(switcher);
		ctrl.appendChild(slider);
		ctrl.addEventListener("click", function(evt){
			evt.stopPropagation();
		});
		switcher.addEventListener("click", function(evt){
			if(slider.style.display === "none"){
				slider.style.display = "inline";
				ctrl.classList.add("show");
			}else{
				slider.style.display = "none";
				ctrl.classList.remove("show");
			}
			evt.stopPropagation();
		});
		slider.addEventListener("change", function(evt) {
			img.style.filter = "brightness(" + evt.target.value + "%)";
		});
		return ctrl;
	},
	svgdef: {
		"book": {
			"vb": "-4 -2 52 50",
			"path": "M41,46L41,46c0,0.553-0.447,1-1,1H12l0,0c-2.762,0-5-2.238-5-5V6c0-2.761,2.238-5,5-5l0,0h26l0,0c0.414,0,0.77,0.252,0.922,0.611C38.972,1.73,39,1.862,39,2v0v7l0,0h1l0,0c0.278,0,0.529,0.115,0.711,0.298C40.889,9.479,41,9.726,41,10c0,0,0,0,0,0V46z M9,42L9,42L9,42c0,1.657,1.344,3,3,3h3V11h-3l0,0c-1.131,0-2.162-0.39-3-1.022V42z M37,9V3H12l0,0l0,0c-1.656,0-3,1.343-3,3s1.344,3,3,3H37L37,9z M39,11H17v34h22V11z M12,7c-0.553,0-1-0.448-1-1s0.447-1,1-1h22c0.553,0,1,0.448,1,1s-0.447,1-1,1H12z"
		},
		"missing": {
			"vb": "-1 0 25 25",
			"path": "M14 2H6C4.89 2 4 2.9 4 4V20C4 21.11 4.89 22 6 22H18C19.11 22 20 21.11 20 20V8L14 2M18 20H6V4H13V9H18V20M15 13C15 14.89 12.75 15.07 12.75 16.76H11.25C11.25 14.32 13.5 14.5 13.5 13C13.5 12.18 12.83 11.5 12 11.5S10.5 12.18 10.5 13H9C9 11.35 10.34 10 12 10S15 11.35 15 13M12.75 17.5V19H11.25V17.5H12.75Z"
		}
	},
	gen_icon: function(which, w, h, fcolor, fcolor2, as_element){
		var pparam = {}, vdef, svstyle;
		if(!fcolor) fcolor = "#9999cc";
		if(which){
			vdef = this.svgdef[which];
			//path element. provide pattr for specific attribute on <path>
			if(vdef.pattr) for(var at in vdef.pattr) pparam[at] = vdef.pattr[at].replace(/\$color/g, fcolor);
			else pparam = {"fill-rule":"evenodd","clip-rule":"evenodd","fill":fcolor};
			pparam.d = vdef.path;
			//<path> class if any
			if(vdef.class) pparam.class = vdef.class;
			//global style
			if(vdef.cfunc) vdef.cfunc(vdef);	//追加で独自の処理を定義
			if(vdef.style) svstyle = vdef.style.replace(/\$color/g, fcolor);
			else if(vdef.more) svstyle = ".st0{fill:" + pparam.fill + "}.st1{fill:" + fcolor2 + "}";
			if(!w){w = 128, h = 150;}
		}else{
			vdef = this.svgdef.missing;
			pparam = {"fill":fcolor, "d": vdef.path};
		}
		return this.gen_svgdata(
			{"viewBox":vdef.vb, "width": w, "height": h},
			this.gen_elt("path", pparam),
			vdef.more || null,
			svstyle,
			null,
			as_element
		);
	},
	gen_svgdata: function(atr, cont, more, svstyle, bg, as_element){
		atr.xmlns = "http://www.w3.org/2000/svg";
		if(bg) cont = this.gen_svg_bg(atr.viewBox, bg) + cont;
		//to add more elements other than <path>. each elt must have class="st0" to fill color
		if(svstyle) cont = this.gen_svg_style(svstyle) + cont + more;
		//console.log(this.gen_elt("svg", atr, cont));
		return as_element ? this.gen_elt("svg", atr, cont) :
		"data:image/svg+xml," + encodeURIComponent(this.gen_elt("svg", atr, cont));
	},
	gen_elt: function(elt, atr, content){
		var tag = "<" + elt;
		if(atr) for(var key in atr) tag += " " + key + "='" + atr[key] + "'";
		return tag + (content ? ">" + content + "</" + elt : "/") + ">";
	},
	gen_svg_style: function(decl){
		return "<style><![CDATA[" + decl + "]]></style>";
	},
	gen_svg_bg: function(vbox, bgcolor){
		var v = vbox.split(/ /),
		attr = ["x", "y", "width", "height", "fill"],
		def = {};
		v.push(bgcolor);
		attr.forEach(function(at, i){def[at] = v[i];});
		return this.gen_elt("rect", def);
	},
	gen_fig: function(imgurl, figclass, figelt, imgalt){
		var imgelt = Util.dom.element("img", "", {"src": imgurl, "alt": imgalt || ""});
		if(!figelt) figelt = Util.dom.element("figure");	//figelt can either be provided from caller, or generate here
		figelt.appendChild(imgelt);
		if(figclass) figelt.className = figclass;
		return figelt;
	},
	get_css_var: function(elt, prop){
		return getComputedStyle(elt).getPropertyValue(prop);
	},
	hsl2rgb: function(hsl, as_css){
		if(!hsl) return false;
		var r = 0, g = 0, b = 0,
		h = hsl.h, //check_calc(ma[1]),	//degがないときはそのまま角度の数値なのでma[2]は無視する
		s = hsl.s, //check_calc(ma[3]),
		l = hsl.l, //check_calc(ma[4]),
		alpha = hsl.alpha,
		c = (1 - Math.abs(2 * l - 1)) * s,
		x = c * (1 - Math.abs((h / 60) % 2 - 1)),
		m = l - c / 2;
		//console.log(h, s, l);
		if(0 <= h && h < 60){
			r = c; g = x; b = 0;
		}else if(60 <= h && h < 120){
			r = x; g = c; b = 0;
		}else if(120 <= h && h < 180){
			r = 0; g = c; b = x;
		}else if(180 <= h && h < 240){
			r = 0; g = x; b = c;
		}else if(240 <= h && h < 300){
			r = x; g = 0; b = c;
		}else if(300 <= h && h < 360){
			r = c; g = 0; b = x;
		}
		r = Math.round((r + m) * 255);
		g = Math.round((g + m) * 255);
		b = Math.round((b + m) * 255);
		return as_css ? `rgb(${r} ${g} ${b} / ${alpha})` : {r, g, b, alpha};
		
	}
};
Util.iiif = {
	logo: null,
	viewer: "",
	default_viewer: "https://uv-v4.netlify.app/uv.html#?manifest=",
	set_viewer_link: function(manifest, canvas, indv){
		 //return this.viewer + manifest + (canvas ? "&canvas=" + canvas : "") + (indv ? "&vhint=individuals" : "");
		 return this.viewer + manifest + (indv ? "&vhint=individuals" : "") + (canvas ? "#canvas=" + canvas : "");
	},
	//test if a uri matches iiif manifest patterns 2022-02-18
	is_manifest_uri: function(uri){
		if(uri.match(/\/(manifest.?(\.json)?|info\.json)$/)){
			return [uri, null];
			//this.addex.iiif_link(span, obj.value);
		}else if(uri.match(/^(.+\/manifest.?(\.json)?|info\.json)#canvas=([^\?]+)/)){
			//add canvas fragment id 2021-09-01
			return [RegExp.$1, RegExp.$3];
			//this.addex.iiif_link(span, RegExp.$1, RegExp.$3);
		}else return false;
	},
	pseudo: "仮IIIFマニフェスト",
	ld: {p:[["b","M 65.2422,2178.75 775.242,1915 773.992,15 65.2422,276.25 v 1902.5"],["b","m 804.145,2640.09 c 81.441,-240.91 -26.473,-436.2 -241.04,-436.2 -214.558,0 -454.511,195.29 -535.9527,436.2 -81.4335,240.89 26.4805,436.18 241.0387,436.18 214.567,0 454.512,-195.29 535.954,-436.18"],["r","M 1678.58,2178.75 968.578,1915 969.828,15 1678.58,276.25 v 1902.5"],["r","m 935.082,2640.09 c -81.437,-240.91 26.477,-436.2 241.038,-436.2 214.56,0 454.51,195.29 535.96,436.2 81.43,240.89 -26.48,436.18 -241.04,436.18 -214.57,0 -454.52,-195.29 -535.958,-436.18"],["b","m 1860.24,2178.75 710,-263.75 -1.25,-1900 -708.75,261.25 v 1902.5"],["b","m 2603.74,2640.09 c 81.45,-240.91 -26.47,-436.2 -241.03,-436.2 -214.58,0 -454.52,195.29 -535.96,436.2 -81.44,240.89 26.48,436.18 241.03,436.18 214.57,0 454.51,-195.29 535.96,-436.18"],["r","m 3700.24,3310 v -652.5 c 0,0 -230,90 -257.5,-142.5 -2.5,-247.5 0,-336.25 0,-336.25 l 257.5,83.75 V 1690 l -258.61,-92.5 V 262.5 L 2735.24,0 v 2360 c 0,0 -15,850 965,950"]],vb:"0 0 493.35999 441.33334",tm:"matrix(1.3333333,0,0,-1.3333333,0,441.33333) scale(0.1)",c:{"b":"2873ab","r":"ed1d33"}},gen: function(h){var elt=Util.dom.sve("svg",[["viewBox",this.ld.vb],["height",h]]),g=Util.dom.sve("g",[["transform",this.ld.tm]]);this.ld.p.forEach(function(pa){g.appendChild(Util.dom.sve("path",[["d",pa[1]],["style","fill:#"+this.ld.c[pa[0]]]]));},this);elt.appendChild(g);return elt;}
};


Util.waka = {
	wbox: null,
	show: function(obj, div, wtype){
		var body = obj.rdfjson[obj.uris.tgrsrc],
		sinfo =  obj.rdfjson[obj.uris.tgrsrc + "#sourceinfo"],
		provider = sinfo ?  Util.uri.split(sinfo[obj.ns.schema + "provider"][0].value, true) : null,
		wo;
		switch(provider){
		case "二十一代集データベース":
			wo = this.get_d21(body, obj.ns);
			break;
		case "万葉集データベース":
			wo = this.get_manyo(body, obj.ns);
			break;
		default:
			wo = this.get_general(body, obj.ns);
		}
		var kami = wo.vparts.splice(0,3).join(" "),
		shimo = [],
		nparts = wo.vparts.length;
		for(var i=0; i<nparts; i += 2) shimo.push(wo.vparts.slice(i, i+2).join(" "));
		var wbox = Util.dom.element("div"),
		wocbar = this.wocbar.set(),
		nav = this.set_prev_next(obj.uris.tgrsrc, wo.zeros),
		vbox = Util.dom.element("span");
		vbox.className = "verse";
		wbox.appendChild(wocbar);
		this.wbox = wbox;
		nav.forEach(function(elt){wbox.appendChild(elt)});

		//initial close if verse is too long;
		if(nparts > 10 || wo.vlen > 64 || document.body.clientWidth < 700) this.wocbar.toggle(wocbar, true);
		if(wo.kotoba) this.add_box(wbox, wo.kotoba, "kotoba");
		else if(wtype === "俳句") this.add_box(wbox, "　", "kotoba");
		if(wo.author) this.add_box(wbox, wo.author, "author");
		this.add_box(vbox, kami, "kami");
		shimo.forEach(function(simo){this.add_box(vbox, simo, "shimo")}, this);
		wbox.appendChild(vbox);
		wbox.classList.add("waka");
		div.insertBefore(wbox, div.firstChild);
	},
	//Waka open/close bar
	wocbar: {
		closer: {char: "▲", msg: "close waka box"},
		opener: {char: "▼", msg: "open waka box"},
		set: function(wbox, type){
			if(wbox){
				//waka以外から利用する場合
				if(!type) type = "image";
				Util.waka.wbox = wbox;
				this.closer.msg = "close " + type + " box";
				this.opener.msg = "open " + type + " box";
			}
			var wbar = Util.dom.element("div", this.closer.char);
			wbar.className = "wbar";
			wbar.title = this.closer.msg;
			wbar.addEventListener("click", function(){
				Util.waka.wocbar.toggle(this);
			});
			return wbar;
		},
		toggle: function(obj, to_close){
			//console.log(obj.innerText, to_close);
			if(obj.innerText === this.closer.char || to_close){
				//Util.waka.wbox.classList.add("hide");
				obj.parentElement.classList.add("hide");
				obj.innerText = this.opener.char;
				obj.title = this.opener.msg;
			}else{
				//Util.waka.wbox.classList.remove("hide");
				obj.parentElement.classList.remove("hide");
				obj.innerText = this.closer.char;
				obj.title = this.closer.msg;
			}
		}
	},
	get_d21: function(body, ns){
		var verse = body[ns.rdfs + "label"][0].value || null,
		desc = body[ns.schema + "description"] || null,
		kotoba,
		author;
		if(!verse || !desc) return false;
		desc.forEach(function(d){
			if(d.value.match(/^［和歌作者原表記］(.*)/)){
				author = RegExp.$1;
			}else if(d.value.match(/^［詞書原表記］(.*)/)){
				kotoba = RegExp.$1.replace(/＋＋/g, "〳〵");
			}
		});
		return {
			"vparts": verse.replace(/＋＋/g, "〳〵").split("／"),
			"kotoba": kotoba,
			"author": author,
			"zeros": "0000000000",
			"vlen": verse.length
		};
	},
	get_manyo: function(body, ns){
		var names = body[ns.schema + "name"] || null,
		desc = body[ns.schema + "description"] || null,
		author = body[ns.schema + "creator"] || null,
		verse,
		kotoba;
		if(!names || !desc) return false;
		names.forEach(function(n){
			if(n.lang === "ja-kana") verse = n.value;
		});
		desc.forEach(function(d){
			if(d.value.match(/^題詞: (.*)/)) kotoba = RegExp.$1;
			if(!verse && d.value.match(/^詞書: (.*)/)) verse = RegExp.$1.replace(/（.*?）/g, "");
		});
		if(!verse) verse = names[0].value;
		return {
			"vparts": verse.split(" "),
			"kotoba": kotoba,
			"author": author ? author[0].value.replace(/^.*name\//, "") : null,
			"zeros": "0000",
			"vlen": verse.length
		};
	},
	get_general: function(body, ns){
		var verse = body[ns.rdfs + "label"][0].value || null,
		desc = body[ns.schema + "description"] || null,
		creator = body[ns.schema + "creator"] || null,
		kotoba, author;
		if(desc) desc.forEach(function(d){
			if(d.value.match(/^(本位句)?(題詞|詞書|前書)[:：] ?(.*)/)) kotoba = RegExp.$3;
			if(d.value.match(/^(本位句)?(俳号)[:：] ?(.*)/)) author = RegExp.$3;
		});
		if(!author && creator) author = "［" + creator[0].value.replace(/^.+\/(ch|nc)name./, "") + "］";
		return {
			"vparts": verse.split(/[ 　／]/),
			"kotoba": kotoba,
			"author": author ,
			"zeros": "0000",
			"vlen": verse.length
		};
	},
	set_prev_next: function(uri, zeros){
		var pn_uri = this.get_serial_prev_next(uri, zeros, [0, 34346]),
		prev_next = [];
		[{"class": "prev", "char": "▶"}, {"class": "next", "char": "◀"}].forEach(function(obj, i){
			var ref = pn_uri[i].uri, elt;
			if(ref){
				elt = Util.dom.element("a", obj.char);
				elt.setAttribute("href", ref);
				elt.title = obj.class + ": " + pn_uri[i].label;
			}else{
				elt = Util.dom.element("span");
			}
			elt.className = "nav " + obj.class;
			prev_next.push(elt);
		});
		return prev_next;
	},
	get_serial_prev_next: function(uri, zeros, minmax){
		var m = uri.match(/^(.*[^\d])(\d+)(S\d?)?$/),
		next_id = Number(m[2]) + 1,
		prev_id = Number(m[2]) - 1;
		return [{
			"uri": prev_id < minmax[0] ? null : "?describe=" + m[1] + Util.str.numformat(prev_id, zeros),
			"label": prev_id
		}, {
			"uri": next_id > minmax[1] ? null : "?describe=" + m[1] + Util.str.numformat(next_id, zeros),
			"label": next_id
		}];
	},
	add_box: function(wbox, str, cls){
		var box = Util.dom.element("span", str.replace(/[〔〕＊]/g, ""));
		box.className = cls;
		wbox.appendChild(box);
	}
};
//more experimental functions
Util.more = {
	submitbtn: null,
	mode: "SPARQL",
	cmeditor: null,
	//parse local RDF instead of SPARQL query 2024-03-06
	proc_local: function(rdf){
		var that = this,
		app = snorql.jrdf || new JsonRDFFormatter(snorql, "", ""),
		val = rdf || this.cmeditor.getValue(),
		//uri = Util.uri.distiller() + "input=" + encodeURIComponent(val);
		uri =  Util.uri.distiller.post;
		if(uri) Util.xhr.post(uri, {input: val}, function(res){
			if(!res) return app.askex.notice_nores("local RDF") ;
			var uris = Object.keys(res), tguri;
			for(var i=0,n=uris.length; i<n; i++){
				if(uris[i].substr(0,2) !== "_:"){
					tguri = uris[i]; break;
				}
			}
			if(!uri) uri = uris[0];
			app.uris = app.addex.uris = {
				tgrsrc: tguri,
				primary: tguri,
				img: [],
				thumb: null,
				home: snorql.homedef.uri,
				proced: []
			}
			app.askex.tguri = tguri;
			app.is_home_uri = true;
			app.has_target_resource = true;
			var rdiv = document.getElementById("ressection");
			if(rdiv.className === "intro"){
				rdiv.classList.remove("intro");
				rdiv.removeChild(rdiv.querySelector("p"));
				rdiv.removeChild(rdiv.querySelector("ul"));
			}
			app.display_result(res, "Parsed local RDF for <" + tguri +">", "RDF parser");
		});
	},
	//setup CodeMirror to listen to query text change. Called from Util.init if distiller uri presents
	cmsetup: function(editor, elts){
		this.submitbtn = elts.qform.parentElement.querySelector("input[type=button]");
		this.cmeditor = editor;
		editor.on("change", function(){Util.more.submitmode();});
	},
	//change submit mode if query text is RDF
	submitmode: function(qtext){
		if(!qtext) qtext = this.cmeditor.getValue();
		if(!qtext || qtext.match(/^\s*(SELECT|PREFIX|DESCRIBE|ASK)/i)){
			if(this.mode !== "SPARQL") set_mode("SPARQL", this);
		}else if(qtext.match(/^\s*(@prefix|@base|[{<\[])/)){
			if(this.mode === "SPARQL") set_mode("RDF", this);
		}
		function set_mode(mode, that){
			if(mode === "SPARQL"){
				that.submitbtn.onclick = function(){snorql.submitQuery();}
				that.submitbtn.value = Snorqldef.home.submit_label[Util.langidx];
			}else{
				that.submitbtn.onclick = function(){Util.more.proc_local();}
				that.submitbtn.value = "Parse RDF";
			}
			that.mode = mode;
		}
	}
};
//＠＠temporal transition 2024-09-04
Util.parse_url_fragparam = function(){
	return this.uri.parse_fragparam();
};
Util.url_disp = function(elt, dispuri, numvars){
	return this.uri.url_disp(elt, dispuri, numvars);
};
Util.url_ctrl_disp = function(node, ev){
	this.uri.url_ctrl_disp(node, ev);
};
Util.snorql_nores_message = function(){
	return ["[検索結果が0でした]", "[no response]"][this.langidx];
};
