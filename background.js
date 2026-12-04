// Manifest V3 service worker. It is stopped whenever idle, so nothing may live only in
// these variables: history is mirrored to chrome.storage.session (survives worker
// restarts, cleared when the browser exits - same lifetime as tab ids) and preferences
// are read from chrome.storage.local (localStorage does not exist here).
var maxHistory = 16;//PerWindow, including the current tab
var dothumbs = false;
var selWindows={},selwIdx={},tabImgs={};//keyed by window id / window id / tab id
var hqthumbs=false;
var onewin=false;
var justback=false;
var disablelasttab=false;
var thumbwidth=100;
var thHeiRatio=0.75;
var currentWindow = -1;//to track which set of tabs to return to the popup.html

var ONE_WINDOW_KEY = -1;//history key used when onewin is enabled, real window ids are never negative
var PREF_KEYS = ['disablelasttab','maxhistory','dothumbs','hqthumbs','showCurrentTab','onewin','justback'];
var STATE_KEY = 'state';
var THUMB_PREFIX = 'thumb_';

// which history list a given window's tabs belong to
function histKey(winId){
	return onewin ? ONE_WINDOW_KEY : winId;
}

function ignoreLastError(){
	return chrome.runtime.lastError;//reading it keeps "Unchecked runtime.lastError" out of the console
}
function noop(){}

function prefOn(v){
	return v === true || v == 'true';
}

function applyPrefs(p){
	var prefMax = parseInt(p["maxhistory"], 10);
	maxHistory = (prefMax > 0 ? prefMax : 15) + 1;//+1 since the current tab occupies a slot
	dothumbs = prefOn(p["dothumbs"]);
	hqthumbs = prefOn(p["hqthumbs"]);
	onewin = prefOn(p["onewin"]);
	justback = prefOn(p["justback"]);
	disablelasttab = prefOn(p["disablelasttab"]);
	thumbwidth = hqthumbs ? 200 : 100;
	if(onewin) currentWindow=ONE_WINDOW_KEY;
	if(!dothumbs) clearThumbs();
	chrome.action.setIcon({path: justback ? 'img/icon19back.png' : 'img/icon19.png'}, ignoreLastError);
	// with no popup set, clicking the button fires action.onClicked instead (see below)
	chrome.action.setPopup({popup: justback ? '' : 'popup.html'}, ignoreLastError);
}

// ---- persistence -----------------------------------------------------------------
var savePending = false;
function saveState(){
	if( savePending ) return;//coalesce all changes made in one go into a single write
	savePending = true;
	Promise.resolve().then(function(){
		savePending = false;
		var o = {};
		o[STATE_KEY] = {selWindows:selWindows, selwIdx:selwIdx, currentWindow:currentWindow, onewin:onewin};
		chrome.storage.session.set(o).catch(noop);
	});
}
function setThumb(tabId,dataUrl){
	tabImgs[tabId]=dataUrl;
	var o = {}; o[THUMB_PREFIX+tabId]=dataUrl;
	chrome.storage.session.set(o).catch(noop);//over quota just means no thumbnail after a restart
}
function dropThumb(tabId){
	if( !tabImgs[tabId] ) return;
	delete tabImgs[tabId];
	chrome.storage.session.remove(THUMB_PREFIX+tabId).catch(noop);
}
function clearThumbs(){
	var keys = Object.keys(tabImgs).map(function(id){return THUMB_PREFIX+id;});
	tabImgs = {};
	if( keys.length ) chrome.storage.session.remove(keys).catch(noop);
}

function loadState(){
	return Promise.all([chrome.storage.local.get(PREF_KEYS), chrome.storage.session.get(null)]).then(function(r){
		var sess = r[1], st = sess[STATE_KEY];
		for(var k in sess){
			if( k.indexOf(THUMB_PREFIX)==0 ) tabImgs[k.substr(THUMB_PREFIX.length)] = sess[k];
		}
		applyPrefs(r[0]);
		if( st && st.onewin === onewin ){
			selWindows = st.selWindows || {};
			selwIdx = st.selwIdx || {};
			currentWindow = st.currentWindow;
		}else{
			return seedHistory();//browser start, install/update, or nothing recorded yet
		}
	}).catch(function(e){
		console.error('LastTabz: could not restore state', e);
	});
}

// Every event waits for the restored state, the worker may have just been woken by that very event.
var stateReady = loadState();
function whenReady(fn){
	return function(){
		var args = arguments;
		stateReady.then(function(){
			fn.apply(null,args);
			saveState();
		});
	};
}

chrome.storage.onChanged.addListener(function(changes,area){
	if( area != 'local' ) return;
	var relevant = PREF_KEYS.some(function(k){return k in changes;});
	if( !relevant ) return;
	stateReady = stateReady.then(function(){
		return chrome.storage.local.get(PREF_KEYS);
	}).then(function(p){
		var wasOnewin = onewin;
		applyPrefs(p);
		if( wasOnewin != onewin ){
			// history is keyed differently in each mode, start over from what is on screen now
			selWindows={};selwIdx={};
			return seedHistory();
		}
	}).catch(noop);
});

// nothing to do in these, but being woken at browser start / install records the tabs that are already showing
chrome.runtime.onStartup.addListener(whenReady(noop));
chrome.runtime.onInstalled.addListener(whenReady(noop));

function clearAll(dup,arr,winid){
	var narr=[],l=arr.length;
	for(var i=0;i<l;i++){if(arr[i]!=dup)narr.push(arr[i]);}
	selwIdx[winid]=narr.length-1;
	return narr;
}

function clearDups(dup,arr,winid){
	var narr=clearAll(dup,arr,winid);
	narr.push(dup);
	selwIdx[winid]=narr.length-1;
	return narr;
}

// Tabs that were already open/active before we started listening (browser startup,
// extension reload) would otherwise be unknown until re-selected.
function seedHistory(){
	return Promise.all([
		chrome.tabs.query({active:true}),
		chrome.windows.getLastFocused().catch(function(){return null;})
	]).then(function(r){
		var tabs = r[0] || [], win = r[1];
		var focusedId = win ? win.id : chrome.windows.WINDOW_ID_NONE;
		// focused window first, so with onewin its tab ends up on top
		tabs.sort(function(a,b){return (b.windowId==focusedId) - (a.windowId==focusedId);});
		for(var t=0;t<tabs.length;t++){
			var key = histKey(tabs[t].windowId);
			if( !selWindows[key] ) selWindows[key] = [];
			if( selWindows[key].indexOf(tabs[t].id) < 0 ) selWindows[key].unshift(tabs[t].id);//oldest position, never above real history
			selwIdx[key] = selWindows[key].length-1;
		}
		if( !onewin && focusedId != chrome.windows.WINDOW_ID_NONE ) currentWindow = focusedId;
		saveState();
	}).catch(noop);
}

function historyAdd(winId,tabId,realWinId){
	if( !selWindows[winId] ){
		selWindows[winId] = [];
		selwIdx[winId]=-1;
	}
	//if( selWindows[winId][selwIdx[winId]] == tabId ) return; //same as one on top already
	
	selWindows[winId].push(tabId);
	selWindows[winId]=clearDups(tabId,selWindows[winId],winId);//selwIdx[winId]+=1; //handles increment as well
	if(selWindows[winId].length >maxHistory){
		//console.log("history exceeded"+ selWindows[winId]);
		selWindows[winId]=selWindows[winId].splice(1,maxHistory);
		//console.log("history exceeded"+ selWindows[winId]);
		selwIdx[winId]-=1;
	}
	if(dothumbs)captureImage(realWinId,tabId);
	//console.log(selwIdx[winId]+' win:'+winId +' tab:'+tabId);
	chrome.action.setTitle({title:(selWindows[winId].length-1)+' LastTabz'}, ignoreLastError);
}
function setCurrentWindow(tabId,selectInfo){
	if(!onewin){
		currentWindow=selectInfo.windowId;
	}
	historyAdd(currentWindow,tabId,selectInfo.windowId);
}
chrome.tabs.onActivated.addListener(whenReady(function(aInfo){
	setCurrentWindow(aInfo.tabId,aInfo);
}));

chrome.windows.onFocusChanged.addListener(whenReady(function(windowId){
	if(windowId!= chrome.windows.WINDOW_ID_NONE && !onewin ){//with onewin everything lives under one key
		currentWindow = windowId;

		// seems like the "current window" may not have history - meaning it is a new window in this case
		// or maybe the current windows history entries had been moved to another window, or closed ???? 
	}
}));

//chrome.tabs.onSelectionChanged.addListener(setCurrentWindow);
//chrome.windows.onFocusChanged.addListener(function(windowId){
//	chrome.tabs.getSelected(windowId,function(tab){
//		setCurrentWindow(tab.id,{windowId:tab.windowId})
//	})
//});

chrome.tabs.onUpdated.addListener(function(tabId,changeInfo,tab) {
	if( changeInfo.status!='complete' ) return;//fires constantly, do not even queue the rest
	stateReady.then(function(){onTabLoaded(tabId,changeInfo,tab);});
});
function onTabLoaded(tabId,changeInfo,tab){
	// captureVisibleTab only ever sees the active tab, so background tabs must not be captured
	if(dothumbs && tab.active && changeInfo.status=='complete')captureImage(tab.windowId,tabId);//while user navigates optionally capture screenshot updates
}

// discarded / prerendered tabs come back with a new id, keep their place in history
chrome.tabs.onReplaced.addListener(whenReady(function(addedTabId,removedTabId){
	for(var w in selWindows){
		if( !selWindows[w] ) continue;
		for(var t=0;t<selWindows[w].length;t++){
			if( selWindows[w][t]==removedTabId ) selWindows[w][t]=addedTabId;
		}
	}
	if(tabImgs[removedTabId]){
		setThumb(addedTabId,tabImgs[removedTabId]);
		dropThumb(removedTabId);
	}
}));

// info is removeInfo {windowId,isWindowClosing} from onRemoved or detachInfo {oldWindowId} from onDetached
function removedTab(closedTab,info) {
	info = info || {};
	var realWin = (typeof(info.windowId)!='undefined') ? info.windowId : info.oldWindowId;
	if( typeof(realWin)=='undefined' ) realWin = currentWindow;
	var key = histKey(realWin);

	dropThumb(closedTab);

	var hist = selWindows[key];
	if( !hist ) return;//nothing tracked for that window (yet)

	var wasOnTop = ( hist[selwIdx[key]] == closedTab );
	var finalTarget = hist[selwIdx[key]-1];
	selWindows[key]=clearAll(closedTab,hist,key);
	var expected = selWindows[key].slice();//what the history should look like once the browser's own pick is undone

	if( disablelasttab || info.isWindowClosing || !wasOnTop || typeof(finalTarget)=='undefined' ) return;

	// the closed tab was the one being viewed: the browser now picks a neighbouring tab,
	// wait for that selection to register in the history, then go to the real last tab instead
	setTimeout(function(){
		chrome.windows.getLastFocused(function(win){
			if( chrome.runtime.lastError || !win ) return;
			if( !onewin && win.id != realWin ) return;//the tab was closed/detached from a window that is not in use
			var h = selWindows[key], curIdx = selwIdx[key];
			if( !h || h.indexOf(finalTarget) < 0 ) return;//target went away in the meantime
			if( h[curIdx] != finalTarget ){
				//undo the accidental selection the browser made, it must neither stay on top nor lose its old position
				selWindows[key]=expected.filter(function(id){return h.indexOf(id) > -1;});//minus anything else closed meanwhile
				selwIdx[key]=selWindows[key].length-1;
				saveState();
				chrome.tabs.update(finalTarget,{active:true},ignoreLastError);
			}
		});
	},3);
}

chrome.tabs.onRemoved.addListener(whenReady(removedTab));

chrome.windows.onRemoved.addListener(whenReady(function(winId) {
	delete selWindows[winId];
	delete selwIdx[winId];
}));

//Warning i you ever sort tabs based on window, references to which window thumb belongs to change here! OR else risk duplicate tracking
chrome.tabs.onDetached.addListener(whenReady(removedTab));
//		function( tabId, d) {
//			selWindows[d.oldWindowId]=clearAll(tabId,selWindows[d.oldWindowId],d.oldWindowId);
//			cleanupEmptyWindows()
//		});

function goToLastTab(index){
	if(!index)index=1;
	var hist = selWindows[currentWindow];
	if( !hist ) return;
	var target = hist[selwIdx[currentWindow]-index];
	if( typeof(target)=='undefined' ) return;//not that much history
	chrome.tabs.update(target,{active:true},ignoreLastError)
}

chrome.commands.onCommand.addListener(whenReady(function(command){
	if(command.substr(0,18)=='navigate-last-tab-'){
		goToLastTab(command.substr(18)-0);
	}
}));

// only fires while the popup is switched off, which applyPrefs does for the "just go back" option
chrome.action.onClicked.addListener(whenReady(function(){
	goToLastTab();
}));

chrome.runtime.onMessage.addListener(function(request, sender, sendResponse){
	stateReady.then(function(){
		if (request.greeting == "gettabs" && selWindows[currentWindow]){
			sendResponse({farewell: selWindows[currentWindow]});
		}else if(request.greeting == "lastab"){
			goToLastTab();
			sendResponse({});
		}else if(request.greeting == "highlightTabs"){
			chrome.tabs.highlight({tabs:JSON.parse(request.tabs)},ignoreLastError);
			sendResponse({});
		}else if(request.greeting == "gettabimg"){
			if(tabImgs[request.tabId]){
				sendResponse({scr: tabImgs[request.tabId]});
			}else{
				sendResponse({});
			}
		}else if(request.greeting == "getallwindowshistory"){
			sendResponse({farewell:selWindows});//mode not
		}else
			sendResponse({});//"reloadprefs" included: preference changes arrive through storage.onChanged
	});
	return true;//the response is sent once the state has been restored
});
// captureVisibleTab is limited to 2 calls per second (MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND),
// so requests are queued, at most one per window, and spaced out
var CAPTURE_MIN_INTERVAL = 600;//ms
var pendingCaptures = {};//windowId -> most recently requested tabId
var captureTimer = null;
var lastCaptureAt = 0;

function captureImage(winId,tabId){
	pendingCaptures[winId]=tabId;//an older request for the same window is for a tab no longer showing
	if( captureTimer ) return;
	captureTimer = setTimeout(runPendingCapture, Math.max(0, lastCaptureAt + CAPTURE_MIN_INTERVAL - Date.now()));
}
function runPendingCapture(){
	captureTimer = null;
	var wins = Object.keys(pendingCaptures);
	if( !wins.length ) return;
	var tabId = pendingCaptures[wins[0]];
	delete pendingCaptures[wins[0]];
	lastCaptureAt = Date.now();
	if( dothumbs ) checkAndCapture(tabId);
	if( wins.length > 1 ) captureTimer = setTimeout(runPendingCapture, CAPTURE_MIN_INTERVAL);
}
function canCaptureUrl(url){
	// chrome://, the web store, devtools, other extensions etc. can be neither scripted nor captured
	return /^(https?|file|ftp):/i.test(url || '') && !/^https?:\/\/(chrome\.google\.com\/webstore|chromewebstore\.google\.com)/i.test(url);
}
function checkAndCapture(tabId){
	chrome.tabs.get(tabId,function(tab){
		if( chrome.runtime.lastError || !tab || !tab.active ) return;//only the active tab is visible to capture
		if( !canCaptureUrl(tab.url) ) return;
		// we only want to capture the header
		chrome.scripting.executeScript({target:{tabId:tabId}, func:function(){return window.scrollY;}}, function(res){
			if( chrome.runtime.lastError || !res || !res[0] ) return;//not permitted on this page, capturing would fail too
			if( res[0].result == 0 ){
				reallyCaptureImage(tab.windowId,tabId);
			}
		});
	});
}


function reallyCaptureImage(winId,tabId){
	chrome.tabs.captureVisibleTab(winId, function(dataUrl){
		if( chrome.runtime.lastError || !dataUrl ) return;
		chrome.tabs.get(tabId,function(tab){
			if( chrome.runtime.lastError || !tab || !tab.active || tab.windowId != winId ) return;//user moved on, the capture is of some other tab
			processCapture(tabId,dataUrl);
		});
	});
}
function processCapture(tabId,dataUrl){
	// no DOM in a service worker: ImageBitmap + OffscreenCanvas stand in for <img> + <canvas>
	fetch(dataUrl).then(function(r){return r.blob();}).then(function(b){return createImageBitmap(b);}).then(function(img){
		{
			var imgWidth = img.width, imgHeight = img.height;
			var cvs = new OffscreenCanvas(thumbwidth, Math.round(thumbwidth*thHeiRatio));
			var tiny = new OffscreenCanvas(1,1);
			var dwidth = imgWidth*0.75, dheight = imgHeight*0.75;
			var ctx = cvs.getContext("2d")
			ctx.clearRect(0,0,cvs.width,cvs.height);
			ctx.drawImage(img, 0,0, imgWidth,imgHeight, 0,0, dwidth,dheight);
			var tctx = tiny.getContext("2d",{willReadFrequently:true});//read back several times per capture
			//drawImage (image, sx,sy, sWidth,sHeight, dx,dy, dWidth,dHeight) //CANVAS
			//check left edge to see if there is no logo/site on image
			var offset = 0;
			var variation = 0;
			var dat, dat2, dat3, avg=[];
			var mean, min, max, median, range, halfRange, maxDist, minDist;
			var ypos=cvs.height*0.0, ypos2=cvs.height*0.33, ypos3=cvs.height*0.66, yheight=cvs.height*0.33;
			while( variation < 15 && offset < imgWidth/4){
				tctx.drawImage(cvs, 5,ypos, 1,yheight, 0,0, 1,1)
				dat = tctx.getImageData(0,0, 1,1).data;
				tctx.drawImage(cvs, 5,ypos2, 1,yheight, 0,0, 1,1)
				dat2 = tctx.getImageData(0,0, 1,1).data;
				tctx.drawImage(cvs, 5,ypos3, 1,yheight, 0,0, 1,1)
				dat3 = tctx.getImageData(0,0, 1,1).data;
				avg = [(dat[0]+dat2[0]+dat3[0])*0.333, (dat[1]+dat2[1]+dat3[1])*0.333, (dat[2]+dat2[2]+dat3[2])*0.333]
				mean = (avg[0] + avg[1] + avg[2])*0.333;

				avg.sort(function(a,b){return a-b;});//numeric, default sort compares as strings
				min = avg[0];//Math.min(avg[0], avg[1], avg[2]);
				max = avg[2];//Math.max(avg[0], avg[1], avg[2]);
				median = avg[1];
				//(avg[0]!=min && avg[0]!=max)?median=avg[0]:0;
				//(avg[1]!=min && avg[1]!=max)?median=avg[1]:0;
				//(avg[2]!=min && avg[2]!=max)?median=avg[2]:0;

				maxDist = max - median,
				minDist = median - min;
				maxDist = Math.max(maxDist, minDist);
				range = (max - min);
				halfRange = range * 0.5;

				//variation = Math.abs(dat[0]-avg[0]) + Math.abs(dat[1]-avg[1]) + Math.abs(dat[2]-avg[2])
				variation = range - (maxDist - halfRange);
				//console.log('variation', variation, offset, avg);
				offset += 5;
				ctx.drawImage(img, offset,0, imgWidth,imgHeight, 0,0, dwidth,dheight);
			}
			if( offset >= imgWidth/4){
				ctx.drawImage(img, imgWidth*0.25,0, imgWidth*0.5,imgWidth*0.5*thHeiRatio, 0,0, cvs.width,cvs.height);
			}
			img.close();
			return cvs.convertToBlob({type:"image/jpeg",quality:1.0});
		}
	}).then(blobToDataUrl).then(function(thumbUrl){
		if( dothumbs ) setThumb(tabId,thumbUrl);
	}).catch(noop);
}
function blobToDataUrl(blob){
	return new Promise(function(resolve,reject){
		var fr = new FileReader();
		fr.onload = function(){resolve(fr.result);};
		fr.onerror = function(){reject(fr.error);};
		fr.readAsDataURL(blob);
	});
}
