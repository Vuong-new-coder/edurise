// MutationObserver tìm khung .on10-math mới, ResizeObserver theo dõi chiều rộng.
// fit thu nhỏ chữ đến giới hạn cho phép rồi bật cuộn ngang nếu công thức vẫn dài.
(function(){
  // Scale moderately wide equations. Keep very long equations scrollable.
  function fit(box){
    if(!box.isConnected || !box.clientWidth)return;
    var math=box.firstElementChild;
    if(!math)return;
    math.style.fontSize='';
    var width=math.scrollWidth, available=box.clientWidth;
    if(width>available+1){
      var px=parseFloat(getComputedStyle(math).fontSize);
      math.style.fontSize=Math.min(px,Math.max(14,px*(available-2)/width))+'px';
    }
    if(box.scrollWidth>available+1){box.tabIndex=0;box.title='Cuộn ngang để xem hết công thức';}
    else{box.removeAttribute('tabindex');box.removeAttribute('title');}
  }
  var sizes=new WeakMap();
  var ro=window.ResizeObserver?new ResizeObserver(function(entries){
    entries.forEach(function(e){var w=e.contentRect.width;if(w!==sizes.get(e.target)){sizes.set(e.target,w);fit(e.target);}});
  }):null;
  function scan(node,add){
    if(node.nodeType!==1)return;
    function handle(b){if(ro){if(add)ro.observe(b);else ro.unobserve(b);}if(add)fit(b);}
    if(node.matches('.on10-math'))handle(node);
    node.querySelectorAll('.on10-math').forEach(handle);
  }
  new MutationObserver(function(changes){
    changes.forEach(function(m){m.removedNodes.forEach(function(el){scan(el,false);});m.addedNodes.forEach(function(el){scan(el,true);});});
  }).observe(document.body,{childList:true,subtree:true});
  function refresh(){document.querySelectorAll('.on10-math').forEach(fit);}
  scan(document.body,true);
  if(document.fonts){document.fonts.ready.then(refresh);document.fonts.addEventListener('loadingdone',refresh);}
  window.addEventListener('resize',refresh);
})();