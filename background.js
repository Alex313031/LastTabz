var maxHistory = 15;//PerWindow
var dothumbs = false;
var selWindows=[],selwIdx=[],tabImgs=[];
var thscale=0.09;
var hqthumbs=false;
var onewin=false;
var justback=false;
var thumbwidth=100;
var thHeiRatio=0.75;
var currentWindow = -1;//to track which set of tabs to return to the popup.html
var tabsWindows=[];

var ONE_WINDOW_KEY = -1;//history key used when onewin is enabled, real window ids are never negative
var prefsLoaded = false;

// which history list a given window's tabs belong to
function histKey(winId){
	return onewin ? ONE_WINDOW_KEY : winId;
}

function fromPrefs(){
	var wasOnewin = onewin;
	var prefMax = parseInt(localStorage["maxhistory"], 10);
	maxHistory = (prefMax > 0 ? prefMax : 15) + 1;//+1 since the current tab occupies a slot
	dothumbs = ((localStorage["dothumbs"]=='true')?true:false);
	if(dothumbs==false)tabImgs=[];
	hqthumbs = ((localStorage["hqthumbs"]=='true')?true:false);
	onewin = ((localStorage["onewin"]=='true')?true:false);
	justback = ((localStorage["justback"]=='true')?true:false);
	if(justback){
		chrome.browserAction.setIcon({path:'img/icon19back.png'});
	}else{
		chrome.browserAction.setIcon({path:'img/icon19.png'});
	}
	if(onewin){
		currentWindow=ONE_WINDOW_KEY;
	}else{
		tabsWindows=[];
	}
	if(!prefsLoaded || wasOnewin != onewin){
		// history is keyed differently in each mode, start over from what is on screen now
		selWindows=[];selwIdx=[];
		seedHistory();
	}
	prefsLoaded = true;
	if(hqthumbs){
		thumbwidth=200;
		//var tim=pim;
		//tim.width=200,tim.height=150;
		//tim = example;
		//tim.width=200,tim.height=150;
		thscale=0.18;
	}else{
		thumbwidth=100;
		//var tim=pim;
		//tim.width=150,tim.height=75;
		//tim = example;
		//tim.width=150,tim.height=75;
		thscale=0.09;
	}
}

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

var iconimg=new Image();
iconimg.src="img/icon19.png";

function updateIcon(windowId){
	//return;
	// if(!dothumbs)return;
	// var curIdx = selwIdx[windowId];
	// if( !selWindows[windowId][curIdx-1] || !tabImgs[selWindows[windowId][curIdx-1]] ){
	// 	//console.log(windowId+'nol'+curIdx+' '+selWindows[windowId][curIdx+1]);
	// 	return;
	// }
	// chrome.tabs.get(selWindows[windowId][curIdx-1], function(tab){
	// 	var icvs = document.createElement('canvas');//icon canvas
	// 	var sx,sy;
	// 	var totalWidth = 19;
	// 	icvs.width=totalWidth
	// 	icvs.height=totalWidth
	// 	var ictx = icvs.getContext("2d");
	// 	favimg=new Image();
	// 	favimg.onload = function(){
	// 		ictx.drawImage(iconimg,0,0);
	// 		//ictx.scale(0.9,0.9);
	// 		ictx.drawImage(favimg,3,2);
	// 		chrome.browserAction.setIcon({imageData:ictx.getImageData(0, 0, 19, 19)});//update icon (to be configurable)
	// 		icvs=null;
	// 	}
	// 	favimg.src=tabImgs[tab.id];//tab.favIconUrl;
	// 	});
}
// Tabs that were already open/active before we started listening (browser startup,
// extension reload) would otherwise be unknown until re-selected.
function seedHistory(){
	chrome.tabs.query({active:true},function(tabs){
		chrome.windows.getLastFocused(function(win){
			var focusedId = (!chrome.runtime.lastError && win) ? win.id : chrome.windows.WINDOW_ID_NONE;
			tabs = tabs || [];
			// focused window first, so with onewin its tab ends up on top
			tabs.sort(function(a,b){return (b.windowId==focusedId) - (a.windowId==focusedId);});
			for(var t=0;t<tabs.length;t++){
				var key = histKey(tabs[t].windowId);
				if( !selWindows[key] ) selWindows[key] = [];
				if( selWindows[key].indexOf(tabs[t].id) < 0 ) selWindows[key].unshift(tabs[t].id);//oldest position, never above real history
				selwIdx[key] = selWindows[key].length-1;
			}
			if( !onewin && focusedId != chrome.windows.WINDOW_ID_NONE ) currentWindow = focusedId;
		});
	});
}

function historyAdd(winId,tabId,realWinId){
	if( !selWindows[winId] ){
		selWindows[winId] = new Array();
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
	chrome.browserAction.setTitle({title:(selWindows[winId].length-1)+' LastTabz'})
	updateIcon(winId);
}
function setCurrentWindow(tabId,selectInfo){
	if(!onewin){
		currentWindow=selectInfo.windowId;
	}else{
		tabsWindows[tabId]=selectInfo.windowId;//no longe rused?
	}
	historyAdd(currentWindow,tabId,selectInfo.windowId);
}
chrome.tabs.onActivated.addListener(function(aInfo){
	setCurrentWindow(aInfo.tabId,aInfo);
});

chrome.windows.onFocusChanged.addListener(function(windowId){
	if(windowId!= chrome.windows.WINDOW_ID_NONE && !onewin ){//with onewin everything lives under one key
		currentWindow = windowId;

		// seems like the "current window" may not have history - meaning it is a new window in this case
		// or maybe the current windows history entries had been moved to another window, or closed ???? 
	}
});

//chrome.tabs.onSelectionChanged.addListener(setCurrentWindow);
//chrome.windows.onFocusChanged.addListener(function(windowId){
//	chrome.tabs.getSelected(windowId,function(tab){
//		setCurrentWindow(tab.id,{windowId:tab.windowId})
//	})
//});

chrome.tabs.onUpdated.addListener(function(tabId,changeInfo,tab) {
	// captureVisibleTab only ever sees the active tab, so background tabs must not be captured
	if(dothumbs && tab.active && changeInfo.status=='complete')captureImage(tab.windowId,tabId);//while user navigates optionally capture screenshot updates
});

// discarded / prerendered tabs come back with a new id, keep their place in history
chrome.tabs.onReplaced.addListener(function(addedTabId,removedTabId){
	for(var w in selWindows){
		if( !selWindows[w] ) continue;
		for(var t=0;t<selWindows[w].length;t++){
			if( selWindows[w][t]==removedTabId ) selWindows[w][t]=addedTabId;
		}
	}
	if(tabImgs[removedTabId]){
		tabImgs[addedTabId]=tabImgs[removedTabId];
		tabImgs[removedTabId]=null;
		cleanupEmptyImages();
	}
});

function ignoreLastError(){
	return chrome.runtime.lastError;//reading it keeps "Unchecked runtime.lastError" out of the console
}

// info is removeInfo {windowId,isWindowClosing} from onRemoved or detachInfo {oldWindowId} from onDetached
function removedTab(closedTab,info) {
	var disablelasttab = ((localStorage["disablelasttab"]=='true')?true:false);
	info = info || {};
	var realWin = (typeof(info.windowId)!='undefined') ? info.windowId : info.oldWindowId;
	if( typeof(realWin)=='undefined' ) realWin = currentWindow;
	var key = histKey(realWin);

	if(tabImgs[closedTab]){
		tabImgs[closedTab]=null;
		cleanupEmptyImages();
	}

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
				chrome.tabs.update(finalTarget,{active:true},ignoreLastError);
			}
		});
	},3);
}

chrome.tabs.onRemoved.addListener(removedTab);

chrome.windows.onRemoved.addListener(function(winId) {
	if( selWindows[winId] ){
		//selWindows[winId] = false;
		//selwIdx[winId]=0;
		selWindows[winId]=null;
		selwIdx[winId]=null;
		cleanupEmptyWindows()
	}
});

//Warning i you ever sort tabs based on window, references to which window thumb belongs to change here! OR else risk duplicate tracking
chrome.tabs.onDetached.addListener(removedTab);
//		function( tabId, d) {
//			selWindows[d.oldWindowId]=clearAll(tabId,selWindows[d.oldWindowId],d.oldWindowId);
//			cleanupEmptyWindows()
//		});

function cleanupEmptyWindows(){
	var nsw = new Array();
	for(var i in selWindows){
		if( typeof(selWindows[i]) == 'object' && selWindows[i]!=null && selWindows[i].length > 0){
			nsw[i]=selWindows[i];
		}
	}
	selWindows=nsw;
}

function cleanupEmptyImages(){
	var nsw = new Array();
	for(var i in tabImgs){
		if( typeof(tabImgs[i]) == 'string' && tabImgs[i]!=null && tabImgs[i].length > 0){
			nsw[i]=tabImgs[i];
		}
	}
	tabImgs=nsw;
}

function goToLastTab(index){
	if(!index)index=1;
	var hist = selWindows[currentWindow];
	if( !hist ) return;
	var target = hist[selwIdx[currentWindow]-index];
	if( typeof(target)=='undefined' ) return;//not that much history
	chrome.tabs.update(target,{active:true},ignoreLastError)
}

chrome.commands.onCommand.addListener(function(command){
	if(command.substr(0,18)=='navigate-last-tab-'){
		goToLastTab(command.substr(18)-0);
	}
});

chrome.runtime.onMessage.addListener(
function(request, sender, sendResponse){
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
		}else if(request.greeting == "reloadprefs"){
			fromPrefs();sendResponse({});
		}else
			sendResponse({});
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
		chrome.tabs.executeScript(tabId, {code:'window.scrollY'}, function(res){
			if( chrome.runtime.lastError || !res ) return;//not permitted on this page, capturing would fail too
			if( res[0] == 0 ){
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
	{
		var pim = new Image();//one per capture, concurrent captures must not share an image
		pim.onload=function(){
			var img = pim;
			var cvs = example;
			cvs.width = thumbwidth;
			cvs.height = thumbwidth*thHeiRatio;
			var dwidth = img.naturalWidth*0.75, dheight = img.naturalHeight*0.75;
			var ctx = cvs.getContext("2d")
			ctx.clearRect(0,0,cvs.width,cvs.height);
			ctx.drawImage(img, 0,0, img.naturalWidth,img.naturalHeight, 0,0, dwidth,dheight);
			var tctx = tiny.getContext("2d",{willReadFrequently:true});//read back several times per capture
			//drawImage (image, sx,sy, sWidth,sHeight, dx,dy, dWidth,dHeight) //CANVAS
			//check left edge to see if there is no logo/site on image
			var offset = 0;
			var variation = 0;
			var dat, dat2, dat3, avg=[];
			var mean, min, max, median, range, halfRange, maxDist, minDist;
			var ypos=cvs.height*0.0, ypos2=cvs.height*0.33, ypos3=cvs.height*0.66, yheight=cvs.height*0.33;
			while( variation < 15 && offset < img.naturalWidth/4){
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
				ctx.drawImage(img, offset,0, img.naturalWidth,img.naturalHeight, 0,0, dwidth,dheight);
			}
			if( offset >= img.naturalWidth/4){
				ctx.drawImage(img, img.naturalWidth*0.25,0, img.naturalWidth*0.5,img.naturalWidth*0.5*thHeiRatio, 0,0, cvs.width,cvs.height);
			}
			tabImgs[tabId]=cvs.toDataURL("image/jpeg",1.0);
		};
		pim.src=dataUrl;
	}
}

var example = document.createElement('canvas');
var tiny = document.createElement('canvas');
tiny.width = 1;
tiny.height = 1;
fromPrefs()
