// Preferences live in chrome.storage.local so the service worker can read them.
// Up to 0.0.5 (Manifest V2) they were in localStorage, copy those over once.
var PREF_KEYS = ['disablelasttab','maxhistory','dothumbs','hqthumbs','showCurrentTab','onewin','justback'];

function loadPrefs(callback){
	chrome.storage.local.get(PREF_KEYS.concat(['prefsMigrated']), function(p){
		p = p || {};
		if( p.prefsMigrated ){ callback(p); return; }
		var toSet = {prefsMigrated:true};
		for(var i=0;i<PREF_KEYS.length;i++){
			var k = PREF_KEYS[i], v = localStorage[k];
			if( typeof(v)!='undefined' && typeof(p[k])=='undefined' ){
				toSet[k] = p[k] = (v=='true') ? true : (v=='false') ? false : v;
			}
		}
		chrome.storage.local.set(toSet, function(){ callback(p); });
	});
}
