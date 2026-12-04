var pOptions=[];
pOptions["disablelasttab"]={def:false,ind:0,name:'Disable Jumping to your Last Tab when you close a tab'};
pOptions["maxhistory"]={def:15,ind:0,name:'Max History per Window '};
pOptions["dothumbs"]={def:false,ind:0,name:'Collect Thumbnails'};
pOptions["hqthumbs"]={def:false,ind:1,name:'HQ Thumbnails (more ram) '};
pOptions["showCurrentTab"]={def:false,ind:0,name:'Show Current Tab at the top of the history list'};
pOptions["onewin"]={def:false,ind:0,name:'One History Menu for All Windows (warning - does not focus other windows yet)'};
pOptions["justback"]={def:false,ind:0,name:'Clicking the menu simply takes you back one tab, set max history to 3 if using this feature'};

var isFirefox = window.navigator.userAgent.indexOf('Firefox') > -1;


// Saves options to chrome.storage.local.
function save_options() {
//  var select = document.getElementById("color");
//  var color = select.children[select.selectedIndex].value;
//  localStorage["favorite_color"] = color;
  	
  	var toSet = {prefsMigrated:true};
  	for( var i in pOptions){
  		if(typeof(pOptions[i].def)=='boolean')
  			toSet[i] = document.getElementById(i).checked;
  		else
  			toSet[i] = document.getElementById(i).value;
  	}
  	// the background service worker picks the change up through chrome.storage.onChanged
  	chrome.storage.local.set(toSet);
	
	
	//localStorage["hqthumbs"] = document.getElementById("hqthumbs").checked;
	//localStorage["showCurrentTab"] = document.getElementById("showCurrentTab").checked;
	//localStorage["maxhistory"] = document.getElementById("maxhistory").value;
	
	
  // Update status to let user know options were saved.
  var status = document.getElementById("status");
  Cr.empty(status).appendChild(Cr.txt("Options Saved."));
  setTimeout(function() {
    Cr.empty(status);
  }, 750);
}
function reset_options() {
	for( i in pOptions){
		if(typeof(pOptions[i].def)=='boolean')
			document.getElementById(i).checked = pOptions[i].def;
		else
			document.getElementById(i).value = pOptions[i].def;
	}
	
	var status = document.getElementById("status");
	Cr.empty(status).appendChild(Cr.txt("You still need to press save, defaults are showing now."));
  setTimeout(function() {
    Cr.empty(status);
  }, 2750);
}

// Restores the form to the saved values from chrome.storage.local.
function restore_options() {
	loadPrefs(function(p){
		for( var i in pOptions){
			if(typeof(pOptions[i].def)=='boolean')
				document.getElementById(i).checked = ((p[i]===true)?true:pOptions[i].def);
			else
				document.getElementById(i).value = ((p[i])?p[i]:pOptions[i].def);
		}
	});


//  var favorite = localStorage["favorite_color"];
//  if (!favorite) {
//    return;
//  }
//  var select = document.getElementById("color");
//  for (var i = 0; i < select.children.length; i++) {
//    var child = select.children[i];
//    if (child.value == favorite) {
//      child.selected = "true";
//      break;
//    }
//  }
}
function init(){
	
	for( i in pOptions){
		if(typeof(pOptions[i].def)=='boolean'){
			var l=document.createElement('label');
			var cb=document.createElement('input');
			cb.setAttribute('type','checkbox');
			cb.setAttribute('id',i);
			if(pOptions[i].ind>0)l.appendChild(document.createTextNode('\u00a0\u00a0\u00a0\u00a0'));
			l.appendChild(cb);
			l.appendChild(document.createTextNode(pOptions[i].name));
			document.body.insertBefore(l,document.getElementById('bsave'));
			//.getElementById(i).checked = ((localStorage[i]=='true')?true:pOptions[i].def);
		}else{
			var l=document.createElement('label');
			var cb=document.createElement('input');
			cb.setAttribute('type','text');
			cb.setAttribute('id',i);cb.setAttribute('size',(pOptions[i].def + '').length);
			if(pOptions[i].ind>0)l.appendChild(document.createTextNode('\u00a0\u00a0\u00a0\u00a0'));
			l.appendChild(cb);
			l.appendChild(document.createTextNode(pOptions[i].name));
			document.body.insertBefore(l,document.getElementById('bsave'));
			//document.getElementById(i).value = ((localStorage[i])?localStorage[i]:pOptions[i].def);
		}
	}
	
	restore_options()
}


document.addEventListener('DOMContentLoaded', function () {
	init()
	document.getElementById('bsave').addEventListener('click', save_options);
	document.getElementById('defa').addEventListener('click', reset_options);

	if( isFirefox ){
		// the Chrome Web Store listing is gone, only the Firefox add-on page is still linked
		document.getElementById('ext_home_row').style.display='';
	}
});
