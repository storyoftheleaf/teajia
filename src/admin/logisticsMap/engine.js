/* eslint-disable */
/* Teajia logistics map engine.
   One plain-JS module, no globals, no libraries, no tiles.

   mountLogisticsMap(el, data, opts) -> { update(data), destroy(), flyTo(viewId) }

   data  { places, routes, borders, parcel, gaps, views, fills, fx, currencies }
         places/routes/borders/parcel are the shapes of core.js PLACES/ROUTES/BORDERS/PARCEL.
         Optional drawing hints: place.pin [lon,lat] (where to draw it if not at ll), place.label
         ('l','r','t','b','bl','br'), place.short, place.near (only shown close in), place.sea
         (where a forwarder sits on the chart), place.to (label when it is a way out);
         route.path [[lon,lat],...], route.lift, route.at (0..1, where its marker sits).
         fills is what has been filled in so far: { v:{}, bills:{}, sellers:{}, via:null, paper:{} }.
   opts  { onFill(id, field, value, extra), onCounts({known, gaps}), onSheet(id|null), reducedMotion }
         onSheet names each sheet as it opens (route:<id>, place:<id>, parcel, paper:<key>,
         seller:<name>, fill:<route>:<field>, key:<fill key>) and null when it closes, so the
         page can make each one a history step; handle.show(id|null) opens one without reporting (openStep).
         onFill is the only way out: the engine never touches storage.
         id is a route id for route fields (mode, carrier, rate, days, chal, from); otherwise
         'place:<id>' (hub), 'parcel' (via, tracking), 'border:<key>' (paper), 'seller:<name>' (place),
         'bill:<key>' (photo; extra is the File), 'misc' (anything else). value null means cleared.
   applyFill(fills, id, field, value) is the matching pure reducer.

   Colours and fonts are CSS custom properties on the root element (.lmx): --lm-*.
*/
const GEO={
 asia:[[92,22],[94.3,18.8],[94.3,16],[95.5,15.8],[97.2,16.8],[97.7,15],[98.2,12.5],[98.6,10],[98.3,8],[99.6,6.5],[100.4,5.4],[101.3,3],[102.5,2.1],[103.5,1.3],[104.2,1.4],[103.4,3.5],[103.4,4.8],[102.2,6.2],[101,6.9],[100.1,8.4],[99.3,9.3],[99.2,11],[100,12.8],[100.6,13.5],[101,12.7],[102.3,12.2],[103,11],[104.5,10.4],[104.8,8.7],[105.3,9],[106.7,10.3],[107.3,10.5],[109,11.5],[109.3,13],[109,15],[108.2,16.1],[107,17.2],[106.4,18],[105.7,19],[106,20],[106.8,20.8],[108,21.6],[109.1,21.5],[109.7,21.5],[109.9,20.3],[110.5,20.3],[110.4,21.3],[111.6,21.6],[113,22],[113.6,22.6],[114.2,22.3],[115,22.7],[116.5,23],[117.2,23.6],[118.1,24.5],[119.3,25.4],[119.7,26.3],[120.2,27.2],[121,28.3],[121.9,29.5],[121.5,30.2],[120.9,30.4],[121.9,30.9],[121.6,31.8],[120.9,32.6],[120.3,34.3],[119.3,35],[120.3,36.1],[122.4,37],[121,37.6],[119,37.3],[118,38.2],[117.7,39],[119,39.5],[121,40.8],[122,40.5],[121.3,39],[122.3,39.5],[124.3,40],[125.2,38.5],[126.5,37.5],[126.3,34.5],[127.5,34.7],[129.3,35.5],[129.4,37],[128.3,38.6],[127.5,39.8],[129.7,41.5],[130.7,42.3],[133,42.8],[135.5,44.5],[138,46.5],[140.5,50],[140,56],[88,56],[88,22]],
 isles:{
  hainan:[[108.7,19.2],[109.6,20],[110.9,20],[111,19.4],[110,18.4],[109,18.4]],
  taiwan:[[121.5,25.3],[122,25],[121.6,24],[121.4,23.1],[120.9,22],[120.7,22.6],[120.1,23.1],[120.2,23.8],[120.9,24.8]],
  luzon:[[120.6,18.5],[122.2,18.4],[122.2,16.5],[121.6,15.9],[121.7,14.3],[123.9,13.8],[124,12.6],[122.6,13.5],[120.9,13.8],[120.6,14.6],[120,15],[120.3,16.2]],
  visayas:[[122,11.8],[123.3,11.5],[125.3,12.4],[125.6,11],[124.8,10.1],[123.3,9.3],[122.5,10.4]],
  mindanao:[[122,7],[123.5,8.6],[125.5,9.7],[126.5,8],[126.2,6.4],[125.4,5.7],[124.2,6.2],[123.8,7.6],[122.2,6.9]],
  palawan:[[117.3,8.4],[118.8,10],[119.6,11.3],[119.3,10.2],[118,8.9]],
  borneo:[[109.1,1.5],[109.7,2],[111.2,1.6],[111.4,2.5],[113,3.2],[114,4.6],[115.5,5.5],[116.7,6.9],[117.6,6.4],[119,5.2],[118,4.3],[117.6,3.2],[118,2.2],[119,1],[117.8,0.7],[117.5,-0.8],[116.5,-1.5],[116.3,-3.5],[114.6,-4],[113,-3.3],[111.6,-3],[110.2,-2.9],[110,-1.4],[109.1,-0.3]],
  sumatra:[[95.3,5.6],[97.5,5.2],[98.7,3.7],[100.4,2.2],[101.7,1.8],[103.4,0.5],[103.8,-1],[104.6,-1.8],[106,-3],[105.8,-5.8],[104.6,-5.8],[103.9,-5.1],[102.3,-4],[101,-2.5],[100.4,-1],[99.1,0.3],[98.7,1.7],[97.6,2.5],[96.5,3.7],[95.3,5]],
  java:[[105.2,-6.8],[106.1,-5.9],[107,-6],[108.6,-6.7],[110.7,-6.4],[111.2,-6.7],[112.7,-6.9],[113.5,-7.7],[114.5,-7.8],[114.4,-8.6],[112.7,-8.4],[110.7,-8.2],[108.7,-7.8],[107.7,-7.7],[106.4,-7.4],[105.4,-6.9]],
  bali:[[114.43,-8.17],[114.6,-8.12],[114.85,-8.19],[115.1,-8.07],[115.35,-8.12],[115.6,-8.25],[115.71,-8.37],[115.6,-8.5],[115.45,-8.57],[115.3,-8.67],[115.24,-8.78],[115.17,-8.84],[115.1,-8.82],[115.14,-8.7],[115.05,-8.62],[114.9,-8.5],[114.7,-8.4],[114.55,-8.3]],
  lombok:[[116.1,-8.4],[116.7,-8.3],[116.6,-8.9],[116,-8.8]],
  sumbawa:[[116.8,-8.6],[118,-8.2],[119,-8.5],[118.9,-8.8],[117,-9]],
  flores:[[119.9,-8.4],[121.5,-8.5],[122.9,-8.2],[122.8,-8.7],[120.2,-8.9]],
  timor:[[123.5,-10.3],[124.5,-9.2],[127,-8.4],[126.5,-9],[124.5,-10.2]],
  sulawesi:[[119.8,0.8],[120.9,1.3],[123.5,0.9],[125.2,1.6],[124.5,0.4],[123,0.4],[121,0.4],[120.2,-0.9],[121.5,-0.9],[123.3,-0.9],[122.8,-1.6],[121.6,-1.9],[122.4,-3.2],[123.2,-4.5],[122.6,-5.4],[121.9,-4.5],[121.3,-3.6],[120.9,-2.7],[120.4,-3.4],[120.4,-5.5],[119.6,-5.5],[119.5,-3.5],[118.8,-2.7],[119.3,-1.2],[119.8,0]],
  newguinea:[[131,-0.8],[134,-0.8],[135,-3.3],[137.8,-1.5],[141,-2.6],[144.5,-3.8],[147.2,-6],[147.8,-7.6],[150.8,-10.3],[148,-10.1],[146,-8],[143.5,-8.3],[142.5,-9.2],[141,-9.1],[139,-8],[138,-8.3],[137.8,-6.7],[135.5,-4.5],[133.2,-4],[132.8,-2.8],[131.2,-1.5]],
  australia:[[113.7,-22.5],[114.2,-26],[115,-30],[115.7,-32],[115,-34.3],[118,-35],[120,-33.9],[124,-33],[126,-32.3],[129,-31.6],[131.2,-31.5],[134.2,-32.6],[135.6,-34.8],[137.7,-32.6],[138.2,-34.5],[139.7,-36.5],[141,-38.1],[143.5,-38.8],[146.3,-39],[147.8,-37.9],[150,-37.3],[151.2,-34],[152.5,-32],[153.5,-28.5],[153,-25.5],[150.8,-23.3],[149.2,-21.3],[147,-19.3],[146,-18.3],[145.3,-15],[143.7,-14.3],[142.5,-10.8],[141.6,-13],[141,-16.5],[139.5,-17.5],[137.5,-16],[135.5,-15],[136.8,-12.3],[133,-11.5],[131,-12.3],[129.6,-15],[128,-14.8],[126,-14],[124.5,-16.3],[122.2,-17.5],[121,-19.6],[117,-20.7],[114.6,-21.8]],
  japan:[[130,33.3],[131,34.2],[132.5,34.3],[135,34.7],[136.8,34.5],[138.7,34.7],[140,35.2],[140.8,36.5],[141,38.3],[141.5,40.5],[140,40.7],[139.8,39],[138.5,37.4],[136.7,37],[136,35.7],[133,35.5],[131,34.5],[129.8,32.6],[130.6,31.2],[131.4,31.5],[131.8,33]],
  hokkaido:[[140,41.5],[141,45.3],[145,43.5],[143,42]]
 },
 world:{
  namerica:[[-168,66],[-162,70],[-141,70],[-125,70],[-110,68],[-95,69],[-82,70],[-78,62],[-90,58],[-82,52],[-78,55],[-65,60],[-56,52],[-66,45],[-70,42],[-75,38],[-76,35],[-81,31],[-80,25],[-82,28],[-84,30],[-90,29],[-97,26],[-97,20],[-94,18],[-90,21],[-87,21],[-88,16],[-83,11],[-80,8],[-78,9],[-85,10],[-92,15],[-97,16],[-105,20],[-110,24],[-112,29],[-115,31],[-117,33],[-121,35],[-124,40],[-124,48],[-130,55],[-140,60],[-150,60],[-158,57],[-165,60],[-165,64]],
  greenland:[[-45,60],[-22,70],[-20,80],[-40,83],[-60,82],[-70,77],[-55,68]],
  samerica:[[-78,9],[-72,12],[-62,10],[-52,5],[-50,0],[-37,-5],[-35,-9],[-39,-15],[-41,-22],[-48,-27],[-54,-34],[-58,-38],[-65,-42],[-68,-50],[-70,-54],[-74,-50],[-73,-40],[-71,-30],[-70,-18],[-76,-14],[-81,-5],[-80,0],[-77,4]],
  africa:[[-17,15],[-16,22],[-10,29],[-6,35],[10,37],[11,33],[20,31],[32,31],[35,24],[38,18],[43,12],[51,11],[48,5],[42,-2],[39,-8],[40,-16],[35,-24],[32,-29],[27,-34],[19,-35],[17,-29],[12,-17],[13,-8],[9,-1],[9,4],[5,6],[-4,5],[-9,5],[-13,9]],
  eurasia:[[-9,37],[-9,43],[-1,44],[-4,48],[2,51],[8,54],[10,57],[6,58],[5,62],[12,66],[22,70],[30,70],[40,67],[45,68],[60,69],[70,73],[80,73],[100,77],[112,74],[130,71],[145,72],[160,70],[170,69],[180,66],[178,63],[165,60],[160,53],[156,51],[156,57],[142,59],[135,55],[140,50],[135,44.5],[130.7,42.3],[128,39],[129.4,36],[126.3,34.5],[125.5,38],[121.5,39.5],[118,38.5],[120.3,36],[120.5,33],[121.8,30.5],[120,27],[117,23.5],[113.5,22.3],[110,21],[108,21.6],[106,19],[109,13],[106.7,10.3],[104.8,8.7],[103,11],[100.6,13.5],[99.3,9.3],[103.5,1.3],[101,3],[98.3,8],[97.7,15],[94.3,16],[92,22],[87,21.5],[80,15],[80,10],[77.5,8],[73,17],[72.5,21],[67,25],[57,25.5],[56.5,27],[50,30],[48,29.5],[51.5,25],[56,24],[59.5,22.5],[55,17],[45,12.7],[43,13],[39,21],[35,28],[34.5,31.5],[36,36],[30,36.5],[27,37],[26,40],[29,41],[36,41.5],[41,41.5],[37,45],[31,46.5],[28,42],[23.5,40],[24,37.5],[22,37],[19.5,41.5],[14,45],[12.5,44],[18,40],[15.5,38],[12,42],[8.5,44],[3,43.3],[0,39],[-2,36.7],[-5,36]],
  uk:[[-5,50],[1,51],[0,53],[-2,56],[-3,58.5],[-6,57],[-4.5,54],[-5,52]],
  madagascar:[[44,-25],[47,-25],[50,-15],[49,-12],[44,-17]],
  nz:[[173,-41],[175,-37],[178,-38],[176,-41],[171,-46],[167,-46],[170,-43]]
 }
};

const CSS=`
.lmx{
color:var(--lm-ink);font-family:var(--lm-fb);font-size:var(--lm-px-15);line-height:var(--lm-lh-1_4);display:grid;gap:30px;min-width:0;-webkit-font-smoothing:antialiased}
.lmx *{box-sizing:border-box;margin:0}
.lmx [hidden]{display:none!important}
.lmx button,.lmx input,.lmx select{font:inherit;color:inherit}
.lmx button{background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent;padding:0}
.lmx button:focus-visible,.lmx input:focus-visible,.lmx select:focus-visible,.lmx label:focus-within{outline:2px solid var(--lm-gap);outline-offset:2px}
.lmx h2,.lmx h3{font-family:var(--lm-fd);font-weight:500}
.lmx .lm-h{font-size:var(--lm-px-26);font-style:italic;margin-bottom:12px;display:flex;align-items:center;gap:12px}
.lmx .lm-h::after{content:"";flex:1;height:var(--lm-px-1);background:linear-gradient(90deg,var(--lm-line2),transparent)}
.lmx .lm-ico{width:22px;height:var(--lm-px-22);flex:none;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.lmx .lm-band{display:grid;gap:30px;min-width:0}
.lmx .lm-col{display:grid;gap:26px;min-width:0;align-content:start}
.lmx .lm-frame{border:1px solid var(--lm-line2);padding:var(--lm-px-4);border-radius:3px;background:var(--lm-sea);box-shadow:0 0 0 4px var(--lm-bg),0 0 0 5px var(--lm-line)}
.lmx .lm-stage{position:relative;height:clamp(var(--lm-px-440),68vh,620px);overflow:hidden}
.lmx .lm-map{display:block;width:100%;height:var(--lm-full);touch-action:pan-y;cursor:grab;user-select:none;-webkit-user-select:none;outline:none}
.lmx .lm-map.lm-drag{cursor:grabbing}
.lmx .lm-views{display:flex;flex-wrap:wrap;gap:4px 18px;margin-top:10px;border-bottom:1px solid var(--lm-line)}
.lmx .lm-views button{flex:0 0 auto;min-height:var(--lm-px-44);min-width:44px;padding:0 var(--lm-px-4);border-bottom:1px solid transparent;font-size:var(--lm-px-13);color:var(--lm-sec)}
.lmx .lm-views button[aria-pressed=true]{color:var(--lm-ink);border-bottom-color:var(--lm-ink)}
.lmx .lm-views .lm-vr{margin-left:auto;display:flex;gap:4px 18px}
.lmx .lm-views .lm-zb{flex:0 0 44px;padding:0;font-size:var(--lm-px-20);color:var(--lm-ink)}
@media(max-width:599px){.lmx .lm-views .lm-zb{display:none}}
@media(min-width:1000px){
 .lmx{gap:36px}
 .lmx .lm-band{grid-template-columns:minmax(0,1fr) 460px;gap:40px;align-items:start}
 .lmx .lm-stage{height:clamp(var(--lm-px-480),calc(100vh - 215px),760px)}
}
/* map ink */
.lmx .lm-map text{font-family:var(--lm-fb);fill:var(--lm-ink)}
.lmx .lm-sea{font-family:var(--lm-fd)!important;font-style:italic;fill:var(--lm-cobalt)!important;letter-spacing:.22em;font-size:var(--lm-px-13)}
.lmx .lm-pl{font-family:var(--lm-fd)!important;font-size:var(--lm-px-16);font-weight:600;paint-order:stroke;stroke:var(--lm-bg);stroke-width:3.5px;stroke-linejoin:round}
.lmx .lm-pls{font-size:var(--lm-px-11);fill:var(--lm-sec)!important;paint-order:stroke;stroke:var(--lm-bg);stroke-width:3px;stroke-linejoin:round}
.lmx .lm-tag{font-size:var(--lm-px-11_5);font-weight:500;paint-order:stroke;stroke:var(--lm-bg);stroke-width:3.5px;stroke-linejoin:round;font-variant-numeric:tabular-nums}
.lmx .lm-deg{font-size:var(--lm-px-11);fill:var(--lm-cobalt)!important;opacity:.75;letter-spacing:.04em}
.lmx .lm-hit{cursor:pointer;outline:none}
.lmx .lm-hit:focus-visible .lm-ring,.lmx .lm-hit:hover .lm-ring{stroke:var(--lm-gap)!important;stroke-opacity:1}
.lmx .lm-rt{transition:opacity .3s}
@keyframes lm-tw{50%{opacity:.25}}
.lmx .lm-twk{animation:lm-tw 3s ease-in-out infinite}
@keyframes lm-bob{50%{transform:translateY(-2.5px)}}
.lmx .lm-bob{animation:lm-bob 4s ease-in-out infinite}
@media(prefers-reduced-motion:reduce){.lmx .lm-twk,.lmx .lm-bob{animation:none}}
/* where a parcel can go */
.lmx .lm-caps{font-family:var(--lm-fb);font-style:normal;font-size:var(--lm-px-11_5);letter-spacing:.1em;text-transform:uppercase;color:var(--lm-sec)}
.lmx .lm-tick{display:inline-block;width:14px;height:var(--lm-px-2);background:var(--lm-gap);vertical-align:middle}
.lmx .lm-q{display:grid;grid-template-columns:34px minmax(0,1fr);gap:4px 0;align-items:baseline;width:100%;min-height:var(--lm-px-46);padding:var(--lm-px-10) 0;border-bottom:1px solid var(--lm-line);text-align:left;font-size:var(--lm-px-15)}
.lmx .lm-q:hover>span:nth-child(2){color:var(--lm-gap)}
.lmx .lm-qn{font-family:var(--lm-fd);font-style:italic;font-size:var(--lm-px-22);line-height:var(--lm-lh-1);color:var(--lm-gap)}
.lmx .lm-qt{grid-column:2;font-size:var(--lm-px-12);color:var(--lm-sec)}
.lmx .lm-split{display:flex;flex-direction:column;gap:0}
@media(min-width:1000px){.lmx .lm-split{display:grid;grid-template-columns:minmax(0,1fr) 460px;gap:40px;align-items:start}}
.lmx .lm-dest{display:grid;grid-template-columns:minmax(0,1fr) 44px 122px;align-items:center;border-bottom:1px solid var(--lm-line);padding:var(--lm-px-16) 0}
.lmx .lm-dests>.lm-dest:first-child{border-top:1px solid var(--lm-line2)}
@media(min-width:760px){.lmx .lm-dest{grid-template-columns:minmax(0,1fr) 150px 240px}}
.lmx .lm-or{display:flex;flex-direction:column;justify-content:center;align-items:flex-end;text-align:right;width:100%;height:var(--lm-px-76);padding-right:var(--lm-px-10)}
.lmx .lm-or-n{font-family:var(--lm-fd);font-style:italic;font-size:var(--lm-px-24);line-height:var(--lm-lh-1_1)}
.lmx .lm-or-n sup{font-size:var(--lm-px-16);color:var(--lm-gap);margin-left:5px;vertical-align:8px;line-height:var(--lm-lh-0)}
.lmx .lm-or-s{font-size:var(--lm-px-12_5);color:var(--lm-sec);margin-top:3px;text-wrap:balance}
.lmx .lm-or-s b{font-weight:400;color:var(--lm-ink)}
.lmx .lm-tabs{margin:0 0 16px}
.lmx .lm-gr{display:grid;gap:0;margin-bottom:24px}
.lmx .lm-gr-r{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;padding:var(--lm-px-12) 0;border-bottom:1px solid var(--lm-line)}
.lmx .lm-gr-hd{display:none}
.lmx .lm-gr-to{grid-column:1/-1}
.lmx .lm-gr-to h3{font-size:var(--lm-px-21);font-style:italic;line-height:var(--lm-lh-1_1)}
.lmx .lm-gr-to small,.lmx .lm-gc small{display:block;font-size:var(--lm-px-12);color:var(--lm-sec);margin-top:3px;line-height:var(--lm-lh-1_25)}
.lmx .lm-gc{display:flex;flex-direction:column;justify-content:flex-start;align-items:stretch;text-align:left;padding:var(--lm-px-10);border:1px solid var(--lm-line);border-radius:3px;min-height:var(--lm-px-76);font-size:var(--lm-px-13);line-height:var(--lm-lh-1_25)}
.lmx .lm-gc i{display:block;font-style:normal;margin-bottom:4px}
.lmx .lm-gc b{display:block;font-weight:500;margin-bottom:2px}
.lmx .lm-gc[data-s=running]{border-color:var(--lm-ink)}
.lmx .lm-gc[data-s=possible]{border-style:dashed;border-color:var(--lm-coast)}
.lmx .lm-gc[data-s=unknown] b,.lmx .lm-gc-no{color:var(--lm-sec)}
.lmx .lm-gc-no{border-style:dotted;display:none}
.lmx button.lm-gc:hover,.lmx .lm-gc[aria-pressed=true]{border-color:var(--lm-parcel)}
.lmx .lm-gc[aria-pressed=true] b{color:var(--lm-parcel)}
@media(min-width:900px){.lmx .lm-gc-no{display:block}.lmx .lm-gr-r{grid-template-columns:200px repeat(var(--n),minmax(0,1fr))}.lmx .lm-gr-hd{display:grid;border-bottom-color:var(--lm-line2)}.lmx .lm-gr-to{grid-column:auto}.lmx .lm-gc i{display:none}}
.lmx .lm-or[data-s=unknown] .lm-or-n{color:var(--lm-sec)}
.lmx .lm-or:hover .lm-or-n,.lmx .lm-or[aria-pressed=true] .lm-or-n{color:var(--lm-parcel)}
.lmx .lm-fan{display:block;width:100%;overflow:visible}
.lmx .lm-fan path{fill:none;vector-effect:non-scaling-stroke;stroke-linecap:round}
.lmx .lm-fan [data-s=running]{stroke:var(--lm-ink);stroke-width:1.4}
.lmx .lm-fan [data-s=possible]{stroke:var(--lm-coast);stroke-width:1.2;stroke-dasharray:7 6}
.lmx .lm-fan [data-s=unknown]{stroke:var(--lm-none);stroke-width:1.6;stroke-dasharray:.1 6}
.lmx .lm-fan .lm-sel{stroke:var(--lm-parcel);stroke-width:2}
.lmx .lm-port{padding-left:var(--lm-px-14);position:relative}
.lmx .lm-port::before{content:"";position:absolute;left:-5px;top:50%;width:9px;height:var(--lm-px-9);margin-top:-5px;border-radius:50%;border:1px solid var(--lm-ink);background:var(--lm-bg)}
.lmx .lm-port h3{font-family:var(--lm-fd);font-style:italic;font-weight:400;font-size:var(--lm-px-28);line-height:var(--lm-lh-1_05)}
@media(min-width:760px){.lmx .lm-port h3{font-size:var(--lm-px-36)}.lmx .lm-or-n{font-size:var(--lm-px-26)}}
.lmx .lm-pass{background:var(--lm-panel);border:1px solid var(--lm-line2);border-radius:var(--lm-r);padding:var(--lm-px-24) var(--lm-px-16) var(--lm-px-26);margin:0 0 4px}
@media(min-width:1100px){.lmx .lm-pass{position:sticky;top:24px;padding:var(--lm-px-28) var(--lm-px-30) var(--lm-px-30)}}
.lmx .lm-pass h3{font-family:var(--lm-fd);font-style:italic;font-weight:400;font-size:var(--lm-px-36);line-height:var(--lm-lh-1_05)}
.lmx .lm-pass>.lm-sub{margin:6px 0 18px}
.lmx .lm-brd{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 16px;border-top:1px solid var(--lm-line2);border-bottom:1px solid var(--lm-line);padding:var(--lm-px-10) 0;margin-bottom:22px;font-size:var(--lm-px-14)}
.lmx .lm-brd i{display:block;margin-bottom:3px}
.lmx .lm-brd>div:first-child,.lmx .lm-brd>div:nth-child(4){grid-column:1/-1}
.lmx .lm-leg{position:relative;padding:0 0 var(--lm-px-24) var(--lm-px-22);border-left:1px solid var(--lm-line2);margin-left:5px}
.lmx .lm-leg.lm-end{border-left-color:transparent;padding-bottom:0}
.lmx .lm-leg::before{content:"";position:absolute;left:-5.5px;top:2px;width:10px;height:var(--lm-px-10);border-radius:50%;background:var(--lm-panel);border:1px solid var(--lm-ink)}
.lmx .lm-leg.lm-end::before{background:var(--lm-ink)}
.lmx .lm-leg h4{font-weight:400;margin-bottom:10px}
.lmx .lm-tt{font-size:var(--lm-px-14)}
.lmx .lm-tt-h{display:none}
.lmx .lm-tt-r{position:relative;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:var(--lm-px-10) 0 var(--lm-px-10) var(--lm-px-12);border-top:1px solid var(--lm-line)}
.lmx .lm-tt-r::before{content:"";position:absolute;left:0;top:13px;bottom:13px;width:2px;background:var(--c)}
.lmx .lm-tt-r small{display:block;font-size:var(--lm-px-12);color:var(--lm-sec)}
.lmx .lm-tt-r [data-l=Days],.lmx .lm-tt-r [data-l=Minimum]{grid-column:1/-1;font-size:var(--lm-px-12_5);color:var(--lm-sec)}
.lmx .lm-tt-r [data-l=Days]::before,.lmx .lm-tt-r [data-l=Minimum]::before{content:attr(data-l) ": "}
.lmx .lm-tt-r [data-l=Cost]{text-align:right}
.lmx .lm-tt-r p{grid-column:1/-1;font-size:var(--lm-px-12_5);color:var(--lm-sec)}
@media(min-width:340px){
 .lmx .lm-tt-h,.lmx .lm-tt-r{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px 16px}
 .lmx .lm-tt-h span:first-child{display:none}
 .lmx .lm-tt-r>span:first-child{grid-column:1/-1;margin-bottom:2px}
 .lmx .lm-tt-h{padding:0 0 var(--lm-px-6) var(--lm-px-12)}
 .lmx .lm-tt-h span{font-size:var(--lm-px-11_5);letter-spacing:.1em;text-transform:uppercase;color:var(--lm-sec)}
 .lmx .lm-tt-r [data-l]{grid-column:auto;font-size:var(--lm-px-14);color:var(--lm-ink);text-align:left}
 .lmx .lm-tt-r [data-l]::before{content:none}
}
.lmx .lm-bd{display:grid;grid-template-columns:70px minmax(0,1fr);gap:10px 12px;font-size:var(--lm-px-14)}
.lmx .lm-bd dt{padding-top:var(--lm-px-2)}
.lmx .lm-bd dd{margin:0}
.lmx .lm-ask{display:block;width:100%;text-align:left;margin-top:22px;padding-top:var(--lm-px-16);border-top:1px solid var(--lm-line2)}
.lmx .lm-ask-q{display:block;font-family:var(--lm-fd);font-style:italic;font-size:var(--lm-px-22);line-height:var(--lm-lh-1_25);color:var(--lm-gap);margin-top:6px}
.lmx .lm-ask-q.lm-ok{color:var(--lm-ink)}
.lmx .lm-ask:hover .lm-ask-q{text-decoration:underline dotted;text-underline-offset:5px}
.lmx .lm-off{position:absolute;right:14px;bottom:56px;width:250px;background:var(--lm-panel);border:1px solid var(--lm-line2);border-radius:var(--lm-r);padding:var(--lm-px-14) var(--lm-px-16) var(--lm-px-6);z-index:2}
.lmx .lm-off button,.lmx .lm-off span{display:flex;align-items:center;width:100%;min-height:var(--lm-px-44);border-top:1px solid var(--lm-line);text-align:left;font-size:var(--lm-px-14)}
.lmx .lm-off p{padding-bottom:var(--lm-px-6)}
.lmx .lm-off button:hover{color:var(--lm-gap)}
.lmx .lm-cells{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}
.lmx .lm-cell{min-height:var(--lm-px-56);padding:var(--lm-px-8) var(--lm-px-10);border-radius:calc(var(--lm-r) * .7);text-align:left;display:flex;flex-direction:column;gap:1px;justify-content:center;border:1px solid var(--lm-line);min-width:0;overflow-wrap:anywhere}
.lmx .lm-cell .lm-lbl{font-size:var(--lm-px-12);color:var(--lm-sec);font-style:normal}
.lmx .lm-cell b{font-weight:500;font-size:var(--lm-px-14)}
.lmx .lm-cell small{font-size:var(--lm-px-12);color:var(--lm-sec)}
.lmx .lm-cell.lm-gapc{border:1px dashed var(--lm-gap);background:var(--lm-gapbg)}
.lmx .lm-cell.lm-gapc b{color:var(--lm-gap);font-weight:400}
.lmx .lm-cell.lm-tc{border:1px dashed var(--lm-gap)}
.lmx .lm-cell.lm-tc small{color:var(--lm-gap)}
.lmx button.lm-cell:hover{border-color:var(--lm-gap)}
/* calculator */
.lmx .lm-calc{display:grid;gap:12px}
.lmx .lm-calc-row{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:0 10px}
.lmx .lm-calc-row label{font-size:var(--lm-px-13);color:var(--lm-sec)}
.lmx .lm-calc-row output{font-family:var(--lm-fd);font-size:var(--lm-px-26)}
.lmx .lm-calc-row input{grid-column:1/-1;width:100%;height:var(--lm-px-44);-webkit-appearance:none;appearance:none;background:none}
.lmx .lm-calc-row input::-webkit-slider-runnable-track{height:var(--lm-px-2);background:var(--lm-line2)}
.lmx .lm-calc-row input::-moz-range-track{height:var(--lm-px-2);background:var(--lm-line2)}
.lmx .lm-calc-row input::-webkit-slider-thumb{-webkit-appearance:none;width:28px;height:var(--lm-px-28);border-radius:50%;background:var(--lm-ink);border:2px solid var(--lm-bg);box-shadow:0 0 0 1px var(--lm-ink);margin-top:-13px}
.lmx .lm-calc-row input::-moz-range-thumb{width:26px;height:var(--lm-px-26);border-radius:50%;background:var(--lm-ink);border:2px solid var(--lm-bg)}
.lmx .lm-seg{display:flex;flex-wrap:wrap;gap:4px 16px;border-bottom:1px solid var(--lm-line)}
.lmx .lm-seg button{flex:0 0 auto;min-height:var(--lm-px-44);min-width:44px;padding:0 var(--lm-px-2);border-bottom:1px solid transparent;font-size:var(--lm-px-13);color:var(--lm-sec);display:flex;align-items:center;gap:5px}
.lmx .lm-seg button .lm-ico{width:17px;height:var(--lm-px-17)}
.lmx .lm-seg button[data-mode=air] .lm-ico{color:var(--lm-air)}.lmx .lm-seg button[data-mode=boat] .lm-ico{color:var(--lm-boat)}.lmx .lm-seg button[data-mode=suitcase] .lm-ico{color:var(--lm-suitcase)}.lmx .lm-seg button[data-mode=hand] .lm-ico{color:var(--lm-hand)}
.lmx .lm-seg button[aria-pressed=true]{color:var(--lm-ink);border-bottom-color:var(--lm-ink)}
.lmx .lm-res{display:grid;gap:0}
.lmx .lm-res button{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:var(--lm-px-52);text-align:left;border-top:1px solid var(--lm-line);padding:var(--lm-px-6) var(--lm-px-2)}
.lmx .lm-res .lm-rn{font-size:var(--lm-px-14)}
.lmx .lm-res small{display:block;font-size:var(--lm-px-12);color:var(--lm-sec)}
.lmx .lm-res .lm-rc{text-align:right;font-size:var(--lm-px-15);font-variant-numeric:tabular-nums}
.lmx .lm-res .lm-rc.lm-g,.lmx .lm-res .lm-rc.lm-g small{color:var(--lm-gap)}
.lmx .lm-res .lm-ico.lm-m-air{color:var(--lm-air)}.lmx .lm-ico.lm-m-boat{color:var(--lm-boat)}.lmx .lm-ico.lm-m-suitcase{color:var(--lm-suitcase)}.lmx .lm-ico.lm-m-hand{color:var(--lm-hand)}.lmx .lm-ico.lm-m-none{color:var(--lm-none)}
/* sheet */
.lmx .lm-sh-wrap{position:fixed;inset:0;z-index:var(--lm-z);display:flex;align-items:flex-end;justify-content:center}
.lmx .lm-sh-back{position:absolute;inset:0;background:var(--lm-scrim)}
.lmx .lm-sh{position:relative;width:100%;max-width:520px;max-height:88vh;overflow-y:auto;background:var(--lm-panel2);border:1px solid var(--lm-line2);border-bottom:0;border-radius:calc(var(--lm-r) * 1.6) calc(var(--lm-r) * 1.6) 0 0;padding:var(--lm-px-20) var(--lm-px-18) var(--lm-px-22);animation:lm-shup .22s ease-out}
@keyframes lm-shup{from{transform:translateY(24px);opacity:0}}
@media(prefers-reduced-motion:reduce){.lmx .lm-sh{animation:none}}
@media(min-width:760px){.lmx .lm-sh-wrap{align-items:center}.lmx .lm-sh{border-bottom:1px solid var(--lm-line2);border-radius:calc(var(--lm-r) * 1.6)}}
.lmx .lm-sh-x{position:absolute;top:6px;right:6px;width:44px;height:var(--lm-px-44);font-size:var(--lm-px-24);color:var(--lm-sec);line-height:var(--lm-lh-1)}
.lmx .lm-sh h2{font-size:var(--lm-px-30);font-style:italic;padding-right:var(--lm-px-40);line-height:var(--lm-lh-1_1)}
.lmx .lm-sub{color:var(--lm-sec);font-size:var(--lm-px-14);margin-top:2px}
.lmx .lm-sh h3{font-size:var(--lm-px-13);font-family:var(--lm-fb);font-weight:500;color:var(--lm-sec);letter-spacing:.08em;text-transform:uppercase;margin:18px 0 8px}
.lmx .lm-facts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.lmx .lm-facts span{font-size:var(--lm-px-13);padding:var(--lm-px-5) var(--lm-px-10);border:1px solid var(--lm-line);border-radius:999px;color:var(--lm-sec)}
.lmx .lm-sh .lm-cells{margin-top:14px}
.lmx .lm-chips{display:flex;flex-wrap:wrap;gap:6px}
.lmx .lm-chips span,.lmx .lm-chips button{font-size:var(--lm-px-14);padding:var(--lm-px-6) var(--lm-px-12);border:1px solid var(--lm-line);border-radius:999px}
.lmx .lm-chips button{min-height:var(--lm-px-44);border:1px dashed var(--lm-gap);color:var(--lm-gap);background:var(--lm-gapbg)}
.lmx .lm-opts{display:grid;gap:8px}
.lmx .lm-opt{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:10px;align-items:center;min-height:var(--lm-px-52);padding:var(--lm-px-8) var(--lm-px-12);border:1px solid var(--lm-line);border-radius:var(--lm-r);text-align:left}
.lmx .lm-opt[aria-pressed=true]{border-color:var(--lm-ink);box-shadow:inset 0 0 0 1px var(--lm-ink)}
.lmx .lm-opt small{display:block;font-size:var(--lm-px-12);color:var(--lm-sec)}
.lmx .lm-g{color:var(--lm-gap);font-size:var(--lm-px-13)}
.lmx .lm-link{color:var(--lm-gap);min-height:var(--lm-px-44);text-decoration:underline dashed;text-underline-offset:4px}
.lmx .lm-link.lm-ok{color:var(--lm-ink);text-decoration:none;text-align:left}
.lmx .lm-tt-r a{color:var(--lm-ink);text-decoration:underline;text-underline-offset:3px}
.lmx .lm-fld{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.lmx .lm-fld input,.lmx .lm-fld select{flex:1 1 120px;min-width:0;min-height:var(--lm-px-48);padding:0 var(--lm-px-14);background:var(--lm-bg);border:1px solid var(--lm-line2);border-radius:var(--lm-r);font-size:var(--lm-px-17)}
.lmx .lm-fld select{flex:0 1 110px}
.lmx .lm-drop{margin-top:10px;display:flex;align-items:center;justify-content:center;gap:10px;min-height:var(--lm-px-72);border:1px dashed var(--lm-gap);border-radius:var(--lm-r);color:var(--lm-gap);background:var(--lm-gapbg);cursor:pointer;text-align:center;padding:var(--lm-px-10);font-size:var(--lm-px-15)}
.lmx .lm-drop.lm-over{border-style:solid}
.lmx .lm-drop img{width:52px;height:var(--lm-px-52);object-fit:cover;border-radius:6px}
.lmx .lm-acts{display:flex;justify-content:space-between;gap:10px;margin-top:18px;flex-wrap:wrap}
.lmx .lm-btn{min-height:var(--lm-px-46);padding:0 var(--lm-px-20);border-radius:999px;border:1px solid var(--lm-line2);font-size:var(--lm-px-15)}
.lmx .lm-btn.lm-pri{background:var(--lm-ink);color:var(--lm-bg);border-color:var(--lm-ink);font-weight:500}
.lmx .lm-btn.lm-quiet{border-color:transparent;color:var(--lm-sec);padding:0 var(--lm-px-8)}
.lmx .lm-acts .lm-rt2{display:flex;gap:8px;margin-left:auto}
`;

const D=Math.PI/180;
const f1=n=>String(Math.round(n*10)/10);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
const lerp=(a,b,t)=>a+(b-a)*t;
const MODES={air:'Air',boat:'Boat',suitcase:'Suitcase',hand:'By hand',post:'Post',courier:'Courier'};
const MCOL={air:'air',boat:'boat',suitcase:'suitcase',hand:'hand',post:'post',courier:'post'};
const mc=m=>'var(--lm-'+(MCOL[m]||'none')+')';
const ICONS={
 air:'<path d="M3 12.5 21 4l-5.5 16-3.5-6.5z"/><path d="M12 13.5 21 4"/>',
 boat:'<path d="M3 16h18l-2.5 4h-13z"/><path d="M11 3v13"/><path d="M11 4.5c4 1.5 6 5 6.5 9H11"/><path d="M11 7C8.5 8.5 7 11 6.5 13.5H11"/>',
 suitcase:'<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M9 8V5h6v3"/><path d="M8.5 8v12M15.5 8v12"/>',
 hand:'<path d="M5 8h14c0 5.5-3 9-7 9s-7-3.5-7-9z"/><path d="M9.5 20h5"/><path d="M12 17v3"/>',
 post:'<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
 none:'<circle cx="12" cy="12" r="8.5" stroke-dasharray="2.5 3"/><path d="M9.8 9.8a2.3 2.3 0 1 1 3.3 2.1c-.7.4-1.1.8-1.1 1.700"/><path d="M12 16.4v.1"/>',
 warehouse:'<path d="M3 10 12 4l9 6v10H3z"/><path d="M7 20v-6h10v6"/><path d="M7 17h10"/>',
 photo:'<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.5" r="3.2"/><path d="M8 6l1.5-2h5L16 6"/>'
};
ICONS.courier=ICONS.box=ICONS.post;ICONS.none=ICONS.none.replace('1.700','1.7');
const iconInner=m=>ICONS[m]||ICONS.none;
const icon=m=>'<svg class="lm-ico lm-m-'+(m&&MODES[m]?m:'none')+'" viewBox="0 0 24 24" aria-hidden="true">'+iconInner(m)+'</svg>';
const FIELDS=['mode','carrier','rate','days','paper','chal'];
const LBL={mode:'Mode',carrier:'Carrier',rate:'Cost',days:'Days',paper:'Paperwork',chal:'Challenges',from:'From'};
const ASK={mode:'How does it travel?',carrier:'Who carries it?',rate:'Add a rate',days:'How many days?',chal:'What goes wrong?',from:'From where?'};
const emptyFills=()=>({v:{},bills:{},sellers:{},via:null,paper:{}});

export function applyFill(fills,id,field,value){
 const F=Object.assign(emptyFills(),fills);F.v=Object.assign({},F.v);F.bills=Object.assign({},F.bills);F.sellers=Object.assign({},F.sellers);F.paper=Object.assign({},F.paper);
 const gone=value===null||value===undefined;
 const put=(o,k)=>{if(gone)delete o[k];else o[k]=value};
 if(id.indexOf('border:')===0)put(F.paper,id.slice(7));
 else if(id.indexOf('seller:')===0)put(F.sellers,id.slice(7));
 else if(id.indexOf('bill:')===0)put(F.bills,id.slice(5));
 else if(id==='parcel'&&field==='via')F.via=gone?null:value;
 else put(F.v,id+':'+field);
 return F;
}

/* ---------- land, prepared once ---------- */
function chaikin(p,n){for(;n>0;n--){const o=[];for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];o.push([a[0]*.78+b[0]*.22,a[1]*.78+b[1]*.22],[a[0]*.22+b[0]*.78,a[1]*.22+b[1]*.78])}p=o}return p}
function inPoly(pt,poly){let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>pt[1])!==(b[1]>pt[1])&&pt[0]<(b[0]-a[0])*(pt[1]-a[1])/(b[1]-a[1])+a[0])c=!c}return c}
let LAND=null;
function land(){
 if(LAND)return LAND;
 const eu=GEO.world.eurasia,ia=eu.findIndex(p=>p[0]===140&&p[1]===50),ib=eu.findIndex(p=>p[0]===92&&p[1]===22);
 const coast=GEO.asia.slice(0,-3).reverse();
 const merged=eu.slice(0,ia).concat(coast,eu.slice(ib+1));
 const raw=[];
 Object.keys(GEO.world).forEach(k=>raw.push({k,p:k==='eurasia'?merged:GEO.world[k],s:1}));
 Object.keys(GEO.isles).forEach(k=>raw.push({k,p:GEO.isles[k],s:2}));
 LAND=raw.map(o=>{
  let p=chaikin(o.p,o.s);
  const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),box=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
  const amp=Math.min(.11,Math.max(box[1]-box[0],box[3]-box[2])*.012);
  const out=[];
  for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length],n=Math.max(1,Math.ceil(Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]))/2.5));
   for(let j=0;j<n;j++){const lon=a[0]+(b[0]-a[0])*j/n,lat=a[1]+(b[1]-a[1])*j/n;out.push([lon+amp*Math.sin(lat*7.3+lon*3.1),lat+amp*Math.sin(lon*6.7+lat*2.3)])}}
  const v=new Float64Array(out.length*3);
  out.forEach((q,i)=>{const c=Math.cos(q[1]*D);v[i*3]=c*Math.cos(q[0]*D);v[i*3+1]=c*Math.sin(q[0]*D);v[i*3+2]=Math.sin(q[1]*D)});
  return{k:o.k,v,ll:out,box};
 });
 return LAND;
}
const SEAS=[
 {t:'PACIFIC OCEAN',ll:[168,14],lv:'g',fs:12},{t:'INDIAN OCEAN',ll:[84,-16],lv:'g',fs:12},
 {t:'SOUTH CHINA SEA',ll:[114.6,13.5],rot:68,lv:'c',fs:13},{t:'JAVA SEA',ll:[111.3,-4.7],lv:'c',fs:11},{t:'PHILIPPINE SEA',ll:[128.5,17],rot:90,lv:'c',fs:11},
 {t:'BALI SEA',ll:[115.15,-7.86],lv:'b',fs:13},{t:'INDIAN OCEAN',ll:[114.75,-8.93],lv:'b',fs:13},{t:'LOMBOK STRAIT',ll:[115.84,-8.6],rot:78,lv:'b',fs:11}
];
const vec=(lon,lat)=>[Math.cos(lat*D)*Math.cos(lon*D),Math.cos(lat*D)*Math.sin(lon*D),Math.sin(lat*D)];
function gc(a,b,t){const A=vec(a[0],a[1]),B=vec(b[0],b[1]),w=Math.acos(Math.max(-1,Math.min(1,A[0]*B[0]+A[1]*B[1]+A[2]*B[2]))),s=Math.sin(w);if(s<1e-9)return[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];const k1=Math.sin((1-t)*w)/s,k2=Math.sin(t*w)/s,v=[A[0]*k1+B[0]*k2,A[1]*k1+B[1]*k2,A[2]*k1+B[2]*k2];return[Math.atan2(v[1],v[0])/D,Math.asin(Math.max(-1,Math.min(1,v[2])))/D]}
function cat(w,t){const n=w.length-1,u=Math.min(n-1e-6,Math.max(0,t*n)),i=Math.floor(u),f=u-i,a=w[i-1]||w[i],b=w[i],c=w[i+1],d=w[i+2]||c;const q=k=>.5*((2*b[k])+(-a[k]+c[k])*f+(2*a[k]-5*b[k]+4*c[k]-d[k])*f*f+(-a[k]+3*b[k]-3*c[k]+d[k])*f*f*f);return[q(0),q(1)]}
const LPOS={r:[10,4.5,'start'],l:[-10,4.5,'end'],t:[0,-23,'middle'],b:[0,21,'middle'],bl:[-10,15,'end'],br:[10,15,'start'],tl:[-8,-20,'end'],tr:[8,-20,'start']};

export function mountLogisticsMap(el,data,opts){
 opts=opts||{};
 const uid='lm'+Math.random().toString(36).slice(2,8);
 const RM=opts.reducedMotion!=null?!!opts.reducedMotion:(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const root=document.createElement('div');root.className='lmx';
 root.innerHTML='<style>'+CSS+'</style>'+
 '<div class="lm-band"><div class="lm-col"><section aria-label="Map"><div class="lm-frame"><div class="lm-stage"><div data-lm="off"></div><svg class="lm-map" role="group" aria-label="Globe and chart of routes"><defs></defs><g data-l="a"></g><g data-l="fx" style="pointer-events:none"></g><g data-l="b"></g></svg></div></div><div class="lm-views" role="group" aria-label="Views"></div></section>'+
 '</div>'+
 '<div class="lm-col lm-side"><section><h2 class="lm-h">Weigh a parcel</h2><div data-lm="calc"></div></section><section><h2 class="lm-h">Next to find out</h2><div data-lm="gaps"></div></section></div></div>'+
 '<section><h2 class="lm-h">Where a parcel can go</h2><div data-lm="lanes"></div></section>'+
 '<div class="lm-sh-wrap" hidden><div class="lm-sh-back"></div><section class="lm-sh" role="dialog" aria-modal="true"><button class="lm-sh-x" aria-label="Close">×</button><div class="lm-sh-body"></div></section></div>';
 el.appendChild(root);
 const $=s=>root.querySelector(s);
 const stage=$('.lm-stage'),svg=$('.lm-map'),gDefs=svg.querySelector('defs'),gA=svg.querySelector('[data-l=a]'),gFx=svg.querySelector('[data-l=fx]'),gB=svg.querySelector('[data-l=b]'),viewsEl=$('.lm-views'),wrap=$('.lm-sh-wrap'),body=$('.lm-sh-body');
 let dead=false;

 /* ---------- data ---------- */
 let PLACES,ROUTES,BORDERS,PARCEL,GAPS,VIEWS,FX,CURS,F,LANES,LINKS;
 const ui={kg:1,m3:.15,mode:'all',lane:(opts&&opts.lane)||null,off:false,sellers:false,grid:!!(opts&&opts.grid)};let uiInit=false;
 function load(d){
  PLACES=d.places||[];ROUTES=d.routes||[];BORDERS=d.borders||{};PARCEL=d.parcel||null;GAPS=d.gaps||[];LANES=d.lanes||[];LINKS=d.sellerLinks||{};
  VIEWS=d.views&&d.views.length?d.views:[{id:'globe',label:'Globe',centre:[120,6]}];
  FX=d.fx||{Yuan:12.68/85,USD:1};CURS=d.currencies||['Yuan','USD','IDR','HKD','NT','AUD'];
  F=Object.assign(emptyFills(),d.fills||{});
  if(!uiInit){uiInit=true;if(PARCEL)ui.kg=PARCEL.kg}
 }
 const Rt=id=>ROUTES.find(r=>r.id===id),Pl=id=>PLACES.find(p=>p.id===id),Ln=id=>LANES.find(l=>l.id===id);
 const pin=id=>{const p=Pl(id);return p?(p.pin||p.ll||null):null};
 function set(id,field,value,extra){F=applyFill(F,id,field,value);if(opts.onFill)opts.onFill(id,field,value,extra)}
 function setKey(key,value){const i=key.lastIndexOf(':');set(key.slice(0,i),key.slice(i+1),value)}
 const has=k=>Object.prototype.hasOwnProperty.call(F.v,k);
 function val(r,f){const k=r.id+':'+f;return has(k)?F.v[k]:r[f]}
 function known(r,f){if(f==='paper')return !r.border||!!(F.paper[r.border]&&F.paper[r.border].ok);const v=val(r,f);return v!==null&&v!==undefined&&v!==''}
 function basis(r){const x=val(r,'rate');return(x&&x.basis)||r.basis}
 function money(x,q){const amt=x.n*q,fx=FX[x.cur];return{amt,cur:x.cur,usd:(x.cur&&x.cur!=='USD'&&fx!=null&&amt)?amt*fx:null}}
 function cost(r){const x=val(r,'rate');return x?money(x,basis(r)==='m3'?ui.m3:ui.kg):null}
 function costAt(r,kg){const x=val(r,'rate');return(!x||basis(r)==='m3')?null:money(x,kg)}
 const costText=c=>num(c.amt)+(c.cur?' '+c.cur:'');
 const usdText=c=>c.usd!=null?'about '+num(Math.round(c.usd))+' USD':'';
 function shortCost(r){const c=cost(r);if(!c)return null;return c.usd!=null?num(Math.round(c.usd))+' USD':costText(c)}
 function show(r,f){
  const v=val(r,f);
  if(f==='paper'){if(!r.border)return{t:'No border',s:''};const ok=F.paper[r.border]&&F.paper[r.border].ok;return{t:(BORDERS[r.border]||{}).name||r.border,s:ok?'confirmed':'to confirm'}}
  if(!known(r,f))return null;
  if(f==='mode')return{t:MODES[v]||v,s:''};
  if(f==='rate'){const b=basis(r)==='m3'?'m³':'kg',fx=FX[v.cur];if(!v.cur&&!v.n)return{t:'0',s:''};return{t:num(v.n)+(v.cur?' '+v.cur:'')+' / '+b,s:(v.cur&&v.cur!=='USD'&&fx!=null&&v.n)?num(v.n*fx)+' USD / '+b:''}}
  if(f==='days')return{t:typeof v==='number'?num(v)+(v===1?' day':' days'):v,s:''};
  return{t:v,s:''};
 }
 function counts(){let k=0,g=0;ROUTES.forEach(r=>{FIELDS.forEach(f=>known(r,f)?k++:g++);known(r,'from')?k++:g++});return{known:k,gaps:g}}
 function sellersOf(id){const out=[];PLACES.forEach(p=>p.sellers&&p.sellers.forEach(s=>{if((F.sellers[s]||p.id)===id)out.push(s)}));return out}
 const unplacedId=()=>{const p=PLACES.find(p=>p.kind==='unknown');return p&&p.id};
 const dim=r=>ui.mode!=='all'&&val(r,'mode')!==ui.mode;
 function gapDone(g){return(g.done||[]).every(t=>{
  if(t==='sellers-placed')return toSort().length===0;
  if(t==='paperwork')return Object.keys(BORDERS).every(k=>F.paper[k]&&F.paper[k].ok);
  if(t.indexOf('key:')===0)return !!F.v[t.slice(4)];
  const i=t.lastIndexOf(':'),r=Rt(t.slice(0,i));return !!r&&known(r,t.slice(i+1))})}
 const gapLabel=g=>{const n=toSort().length;return g.label.replace('{unplaced}',n+' seller'+(n===1?'':'s'))};

 /* ---------- panels ---------- */
 function cellHTML(r,f){
  const d=show(r,f),fill='data-fill="'+r.id+':'+f+'"';
  if(f==='paper'){if(!r.border)return'<div class="lm-cell"><i class="lm-lbl">Paperwork</i><b>No border</b></div>';
   return'<button class="lm-cell'+(known(r,f)?'':' lm-tc')+'" '+fill+'><i class="lm-lbl">Paperwork</i><b>'+esc(d.t)+'</b><small>'+d.s+'</small></button>'}
  if(!d)return'<button class="lm-cell lm-gapc" '+fill+'><i class="lm-lbl">'+LBL[f]+'</i><b>'+ASK[f]+'</b></button>';
  return'<button class="lm-cell" '+fill+'><i class="lm-lbl">'+LBL[f]+'</i><b>'+esc(d.t)+'</b>'+(d.s?'<small>'+esc(d.s)+'</small>':'')+(f==='rate'&&F.bills[r.id]?'<small>bill saved</small>':'')+'</button>';
 }
 const GOODS={yes:'goes',maybe:'maybe',hard:'hard',unknown:'not known'};
 const STATUS={running:'Running',possible:'Could open',unknown:'Not charted'};
 const WAYWORD={post:'Post',courier:'Courier',forwarder:'Forwarder',warehouse:'Fulfilment warehouse',carry:'Carried',hand:'By hand'};
 const WAYCOL={post:'post',courier:'air',forwarder:'none',warehouse:'none',carry:'suitcase',hand:'hand'};
 const laneAns=l=>F.v['lane:'+l.id+':answer'];
 const tick='<i class="lm-tick" role="img" aria-label="not known"></i>';
 const what=l=>l.tea==='unknown'&&l.teaware==='unknown'?'nothing known yet':'tea <b>'+(GOODS[l.tea]||GOODS.unknown)+'</b>, teaware <b>'+(GOODS[l.teaware]||GOODS.unknown)+'</b>';
 const DRANK=['bali-shop','pickup','australia','us','uk','eu'];
 function dests(){const g=[];LANES.forEach(l=>{let x=g.find(d=>d.b===l.b);if(!x){x={b:l.b,to:l.to,ls:[]};g.push(x)}x.ls.push(l)});
  const rk=b=>{const i=DRANK.indexOf(b);return i<0?99:i};return g.sort((x,y)=>rk(x.b)-rk(y.b))}
 function openQs(){return GAPS.map((g,i)=>[g,i]).filter(x=>!gapDone(x[0])).slice(0,3)}
 const qNum=id=>{const q=openQs().findIndex(x=>(x[0].go||{}).lane===id);return q<0?0:q+1};
 const RH=76;
 function fan(ls,sel){const H=ls.length*RH,mid=H/2;
  return'<svg class="lm-fan" viewBox="0 0 100 '+H+'" height="'+H+'" preserveAspectRatio="none" aria-hidden="true">'+ls.map((l,i)=>{const y=RH/2+i*RH;return'<path data-s="'+l.status+'"'+(l.id===sel?' class="lm-sel"':'')+' d="M0 '+y+'C55 '+y+' 45 '+mid+' 100 '+mid+'"/>'}).join('')+'</svg>'}
 function destHTML(d){const sel=ui.lane;
  return'<div class="lm-dest"><div>'+d.ls.map(l=>{const n=qNum(l.id);
   return'<button class="lm-or" data-s="'+l.status+'" data-pick="'+l.id+'" aria-pressed="'+(l.id===sel)+'"><span class="lm-or-n">'+esc(l.from)+(n?'<sup>'+n+'</sup>':'')+'</span><span class="lm-or-s">'+STATUS[l.status]+' · '+what(l)+'</span></button>'}).join('')+'</div>'+
   fan(d.ls,sel)+'<div class="lm-port"><p class="lm-caps">'+(d.b==='bali-shop'?'To the shop':'To a buyer in')+'</p><h3>'+esc(d.to)+'</h3></div></div>'}
 const v=x=>x?esc(x):tick;
 const wslug=n=>String(n).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40)||'way';
 function contactHTML(c){const s=String(c).trim();if(/^https?:\/\//i.test(s))return'<a href="'+esc(s)+'" target="_blank" rel="noopener noreferrer">'+esc(s.replace(/^https?:\/\/(www\.)?/i,'').split('/')[0])+'</a>';if(/^[^@\s]+@[^@\s]+$/.test(s))return'<a href="mailto:'+esc(s)+'">'+esc(s)+'</a>';return esc(s)}
 function passHTML(){const l=Ln(ui.lane);if(!l)return'';const ans=laneAns(l),ws=l.ways||[];
  return'<section class="lm-pass" data-lm="pass"><h3>'+esc(l.from)+' → '+esc(l.to)+'</h3><p class="lm-sub">'+STATUS[l.status]+' · '+what(l).replace(/<\/?b>/g,'')+'</p>'+
  '<div class="lm-brd">'+[['Carried by',l.carrier],['Days',l.days],['Cost',l.cost]].concat(l.minOrder?[['Smallest order',l.minOrder]]:[]).map(x=>'<div><i class="lm-caps">'+x[0]+'</i><span>'+v(x[1])+'</span></div>').join('')+'</div>'+
  '<div class="lm-leg"><h4 class="lm-caps">Leaves '+esc(l.from)+' · '+(ws.length?ws.length+(ws.length===1?' way':' ways'):'no way recorded yet')+'</h4>'+
   (ws.length?'<div class="lm-tt"><div class="lm-tt-h"><span>Way</span><span>Cost</span><span>Days</span><span>Minimum</span></div>'+ws.map(w=>{const wk='way:'+l.id+':'+wslug(w.name)+':story',st=F.v[wk];return'<div class="lm-tt-r" style="--c:var(--lm-'+(WAYCOL[w.kind]||'none')+')"><span>'+esc(w.name)+'<small>'+(WAYWORD[w.kind]||'')+'</small></span><span data-l="Cost">'+v(w.cost)+'</span><span data-l="Days">'+v(w.days)+'</span><span data-l="Minimum">'+v(w.min)+'</span>'+(w.challenge?'<p>'+esc(w.challenge)+'</p>':'')+((w.contact||w.checked)?'<p>'+(w.contact?contactHTML(w.contact):'')+(w.contact&&w.checked?' · ':'')+(w.checked?'Checked '+esc(w.checked):'')+'</p>':'')+'<p><button class="lm-link'+(st?' lm-ok':'')+'" data-fillkey="'+esc(wk)+'" data-wayname="'+esc(w.name)+'">'+(st?'Used · '+esc(st):'Used it? Say how it went')+'</button></p></div>'}).join('')+'</div>':'')+
   '</div>'+
  '<div class="lm-leg"><h4 class="lm-caps">At the border</h4><dl class="lm-bd"><dt class="lm-caps">Duty</dt><dd>'+v(l.duty)+'</dd><dt class="lm-caps">Papers</dt><dd>'+v(l.paperwork)+'</dd><dt class="lm-caps">All in</dt><dd>'+v(l.allIn)+'</dd></dl></div>'+
  '<div class="lm-leg lm-end"><h4 class="lm-caps">Arrives '+esc(l.to)+(l.days?' · '+esc(l.days):'')+'</h4>'+(l.note?'<div class="lm-note" data-note></div>':'')+'</div>'+
  (l.next?'<button class="lm-ask" data-fillkey="lane:'+l.id+':answer"><span class="lm-caps">'+(ans?'What you found out':'Next to find out')+'</span><span class="lm-ask-q'+(ans?' lm-ok':'')+'">'+esc(ans||l.next)+'</span></button>':'')+
  '</section>'}
 const tabsHTML=()=>'<div class="lm-views lm-tabs" role="group" aria-label="How to show routes"><button data-grid="0" aria-pressed="'+!ui.grid+'">Routes</button><button data-grid="1" aria-pressed="'+ui.grid+'">Grid</button></div>';
 const lead=l=>{const ws=l.ways||[];return ws.find(w=>w.cost)||ws[0]||null};
 const usedOn=l=>(l.ways||[]).some(w=>F.v['way:'+l.id+':'+wslug(w.name)+':story']);
 const ORIGIN={bali:'Bali',china:'China',australia:'Australia',hongkong:'Hong Kong',taiwan:'Taiwan'};
 const orig=l=>l.id.split('-')[0];
 function gridHTML(){const ds=dests(),ks=[];LANES.forEach(l=>{if(!ks.includes(orig(l)))ks.push(orig(l))});
  const fr=ks.sort((a,b)=>(a==='bali'?-1:b==='bali'?1:0)),name=k=>ORIGIN[k]||(LANES.find(l=>orig(l)===k)||{}).from||k;
  const cols='style="--n:'+fr.length+'"';
  return'<div class="lm-gr" '+cols+'><div class="lm-gr-r lm-gr-hd"><span></span>'+fr.map(f=>'<span class="lm-caps">From '+esc(name(f))+'</span>').join('')+'</div>'+
  // An origin-specific duty belongs on its lane card, never under the whole destination.
  ds.map(d=>{const duty=d.ls.every(l=>l.duty===d.ls[0].duty)?d.ls[0].duty:null;
   return'<div class="lm-gr-r"><div class="lm-gr-to"><p class="lm-caps">'+(d.b==='bali-shop'?'Into':'To')+'</p><h3>'+esc(d.to)+'</h3>'+(duty?'<small>'+esc(duty)+'</small>':'')+'</div>'+
   fr.map(f=>{const l=d.ls.find(x=>orig(x)===f);
    if(!l)return'<div class="lm-gc lm-gc-no"><i class="lm-caps">From '+esc(name(f))+'</i><span>No route yet</span></div>';
    const w=lead(l),n=(l.ways||[]).length;
    return'<button class="lm-gc" data-s="'+l.status+'" data-pick="'+l.id+'" aria-pressed="'+(l.id===ui.lane)+'"><i class="lm-caps">From '+esc(name(f))+'</i><b>'+STATUS[l.status]+(usedOn(l)?' · used':'')+'</b>'+
     (w?'<span>'+esc(w.name)+'</span><small>'+[w.cost,w.days].filter(Boolean).map(esc).join(' · ')+'</small>':'<small>No way recorded yet</small>')+
     (n>1?'<small>'+n+' ways</small>':'')+'</button>'}).join('')+'</div>'}).join('')+'</div>'}
 function lanesHTML(){const ds=dests();if(!Ln(ui.lane)){const q=openQs().find(x=>(x[0].go||{}).lane);ui.lane=q?q[0].go.lane:(LANES[0]&&LANES[0].id)}
  const side=matchMedia('(min-width:1100px)').matches,p=passHTML();
  if(ui.grid)return tabsHTML()+gridHTML()+p;
  return tabsHTML()+'<div class="lm-split"><div class="lm-dests">'+ds.map(d=>destHTML(d)+(!side&&d.ls.some(l=>l.id===ui.lane)?p:'')).join('')+'</div>'+(side?p:'')+'</div>'}
 function toSort(){const out=[];PLACES.filter(p=>p.kind==='unknown'||p.kind==='region').forEach(p=>sellersOf(p.id).forEach(s=>out.push(s)));return out}
 function offHTML(){const ss=toSort();if(!ui.sellers||!ui.off||!ss.length)return'';
  return'<div class="lm-off"><p class="lm-caps">Not on the chart</p>'+ss.map(s=>LINKS[s]?'<button data-go="'+esc(LINKS[s])+'">'+esc(s)+'</button>':'<span>'+esc(s)+'</span>').join('')+'</div>'}
 function gapsHTML(){const qs=openQs();
  return qs.map((x,i)=>{const l=Ln((x[0].go||{}).lane);return'<button class="lm-q" data-gap="'+x[1]+'"><span class="lm-qn">'+(i+1)+'</span><span>'+esc(gapLabel(x[0]))+'</span><span class="lm-qt">'+(l?esc(l.from)+' → '+esc(l.to):'')+'</span></button>'}).join('')||'<p class="lm-sub">Nothing waiting.</p>'}
 function pick(id){ui.lane=id;ui.off=false;renderPanels();const e=$('[data-lm=pass]');if(e)e.scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'})}
 function resHTML(){
  const all=ROUTES.filter(r=>ui.mode==='all'||val(r,'mode')===ui.mode),rs=all.filter(r=>known(r,'rate')),more=all.length-rs.length;
  return rs.map(r=>{const c=cost(r),d=show(r,'days'),fr=val(r,'from');
   return'<button data-route="'+r.id+'">'+icon(val(r,'mode'))+'<span class="lm-rn">'+esc(r.name)+'<small>'+esc(fr||'?')+' → '+esc(r.to)+'</small></span>'+
   (c?'<span class="lm-rc">'+costText(c)+'<small>'+(usdText(c)||(d?esc(d.t):''))+'</small></span>':'<span class="lm-rc lm-g">'+(basis(r)==='m3'?'rate per m³?':'rate?')+'<small>'+(d?esc(d.t):'days?')+'</small></span>')+'</button>'}).join('')+(more?'<button data-panel="lanes"><span></span><span class="lm-rn lm-g">'+more+' more '+(more===1?'way has':'ways have')+' no rate yet</span><span></span></button>':'')||'<button disabled><span></span><span class="lm-rn"><small>Nothing travels this way yet</small></span><span></span></button>';
 }
 function calcHTML(){
  const seg=[['all','All'],['air','Air'],['boat','Boat'],['suitcase','Suitcase'],['hand','Hand']];
  return'<div class="lm-calc"><div class="lm-calc-row"><label for="'+uid+'kg">Parcel weight</label><output data-o="kg">'+num(ui.kg)+' kg</output><input id="'+uid+'kg" data-i="kg" type="range" min="0.5" max="40" step="0.1" value="'+ui.kg+'"></div>'+
  '<div class="lm-calc-row"'+(ui.mode==='boat'||ui.mode==='all'?'':' hidden')+'><label for="'+uid+'m3">Volume, for the boat</label><output data-o="m3">'+num(ui.m3)+' m³</output><input id="'+uid+'m3" data-i="m3" type="range" min="0.05" max="2" step="0.05" value="'+ui.m3+'"></div>'+
  '<div class="lm-seg" role="group" aria-label="Mode">'+seg.map(s=>'<button data-mode="'+s[0]+'" aria-pressed="'+(ui.mode===s[0])+'">'+(s[0]==='all'?'':icon(s[0]))+s[1]+'</button>').join('')+'</div>'+
  '<div class="lm-res">'+resHTML()+'</div></div>';
 }
 function renderPanels(){
  $('[data-lm=lanes]').innerHTML=lanesHTML();$('[data-lm=off]').innerHTML=offHTML();$('[data-lm=gaps]').innerHTML=gapsHTML();
  const slot=$('[data-note]');if(opts.onNote)opts.onNote(slot,slot?ui.lane:null);
  const c=$('[data-lm=calc]');
  if(!c.firstChild||c.dataset.m!==ui.mode){c.innerHTML=calcHTML();c.dataset.m=ui.mode;
   c.querySelectorAll('input[type=range]').forEach(i=>{i.oninput=()=>{const k=i.dataset.i;ui[k]=+i.value;c.querySelector('[data-o='+k+']').textContent=num(ui[k])+(k==='kg'?' kg':' m³');c.querySelector('.lm-res').innerHTML=resHTML();render()}})}
  else c.querySelector('.lm-res').innerHTML=resHTML();
  if(opts.onCounts)opts.onCounts(counts());
 }
 function changed(){renderPanels();render()}

 /* ---------- sheet ---------- */
 let lastFocus=null,fillCtx=null,cur=null,quiet=false;
 function mark(id){if(id===cur)return;cur=id;if(!quiet&&opts.onSheet)opts.onSheet(id)}
 function sheet(html){if(wrap.hidden)lastFocus=document.activeElement;body.innerHTML=html;wrap.hidden=false;wrap.querySelector('.lm-sh').scrollTop=0}
 function closeSheet(){if(!wrap.hidden){wrap.hidden=true;mark(null);fillCtx=null;if(lastFocus&&lastFocus.focus&&document.contains(lastFocus))lastFocus.focus()}}
 const factsHTML=a=>(a=a&&a.filter(Boolean))&&a.length?'<div class="lm-facts">'+a.map(f=>'<span>'+esc(f)+'</span>').join('')+'</div>':'';
 function openRoute(id){const r=Rt(id);if(!r)return;mark('route:'+id);const c=cost(r),fr=val(r,'from');
  sheet('<h2>'+esc(r.name)+'</h2><p class="lm-sub">'+(fr?esc(fr):'<button class="lm-link" data-fill="'+r.id+':from">From where?</button>')+' → '+esc(r.to)+'</p>'+factsHTML(r.facts)+
  '<div class="lm-cells">'+FIELDS.map(f=>cellHTML(r,f)).join('')+'</div>'+
  '<h3>A '+num(ui.kg)+' kg parcel</h3><div class="lm-opts"><div class="lm-opt">'+icon(val(r,'mode'))+'<span>'+(c?costText(c):'<span class="lm-g">Needs a rate</span>')+'<small>'+(c?usdText(c):'')+'</small></span><span>'+((show(r,'days')||{}).t||'<span class="lm-g">days?</span>')+'</span></div></div>'+
  (Ln(r.lane)?'<div class="lm-acts"><span></span><button class="lm-btn" data-lane="'+r.lane+'">'+esc(Ln(r.lane).from)+' → '+esc(Ln(r.lane).to)+'</button></div>':''))}
 function openPlace(id){const p=Pl(id);if(!p)return;mark('place:'+id);const sl=sellersOf(id);let h='<h2>'+esc(p.name)+'</h2><p class="lm-sub">'+esc(p.sub||'')+(p.cur?' · pays in '+esc(p.cur):'')+'</p>'+factsHTML(p.facts);
  if(p.kind==='forwarder'){const r=Rt(p.route),hub=F.v['place:'+id+':hub'];
   h+='<div class="lm-cells"><button class="lm-cell'+(hub?'':' lm-gapc')+'" data-fillkey="place:'+id+':hub"><i class="lm-lbl">Hub address</i><b>'+(hub?esc(hub):'Where do sellers send to?')+'</b></button>'+(r?['mode','rate','days','chal'].map(f=>cellHTML(r,f)).join(''):'')+'</div>';
   const other=PLACES.find(q=>q.kind==='forwarder'&&q.id!==id);if(other)h+='<div class="lm-acts"><span></span><button class="lm-btn" data-place="'+other.id+'">'+esc(other.name)+' →</button></div>'}
  if(!ui.sellers);
  else if(p.kind==='unknown')h+='<h3>'+sl.length+' to place</h3><div class="lm-chips">'+sl.map(s=>'<button data-seller="'+esc(s)+'">'+esc(s)+'</button>').join('')+'</div>';
  else if(sl.length)h+='<h3>'+sl.length+' seller'+(sl.length===1?'':'s')+'</h3><div class="lm-chips">'+sl.map(s=>'<span>'+esc(s)+'</span>').join('')+'</div>';
  if(PARCEL&&id===PARCEL.at&&!F.via)h+='<h3>Waiting here</h3><div class="lm-opts"><button class="lm-opt" data-parcel="1">'+icon('box')+'<span>'+num(PARCEL.kg)+' kg from '+esc(PARCEL.seller)+'<small>'+PARCEL.purchases+' purchases · no forwarder</small></span><span class="lm-g">assign</span></button></div>';
  const homes=PLACES.filter(q=>q.kind==='home').map(q=>q.id),hub=PARCEL&&PARCEL.at;
  const rs=ROUTES.filter(r=>r.a===id||r.b===id||(p.kind==='home'&&(homes.indexOf(r.a)>=0||homes.indexOf(r.b)>=0))||(p.kind==='source'&&p.cur==='Yuan'&&r.a===hub));
  if(rs.length&&p.kind!=='forwarder')h+='<h3>Routes</h3><div class="lm-opts">'+rs.map(r=>{const c=cost(r);return'<button class="lm-opt" data-route="'+r.id+'">'+icon(val(r,'mode'))+'<span>'+esc(r.name)+'<small>'+esc(val(r,'from')||'?')+' → '+esc(r.to)+'</small></span><span>'+(c?costText(c):'<span class="lm-g">rate?</span>')+'</span></button>'}).join('')+'</div>';
  sheet(h)}
 function placeSeller(s){mark('seller:'+s);sheet('<h2>'+esc(s)+'</h2><p class="lm-sub">Where are they?</p><h3>Pick a place</h3><div class="lm-opts">'+PLACES.filter(p=>p.kind==='source').map(p=>'<button class="lm-opt" data-put="'+p.id+'" data-s="'+esc(s)+'"><span></span><span>'+esc(p.name)+'<small>'+esc(p.sub||'')+'</small></span><span></span></button>').join('')+'</div><div class="lm-acts"><button class="lm-btn lm-quiet" data-place="'+unplacedId()+'">Back</button></div>')}
 function openParcel(){if(!PARCEL)return;mark('parcel');const via=F.via&&Rt(F.via),c=via&&costAt(via,PARCEL.kg),trk=F.v['parcel:tracking'],at=Pl(PARCEL.at);
  sheet('<h2>'+num(PARCEL.kg)+' kg from '+esc(PARCEL.seller)+'</h2><p class="lm-sub">'+(via?'Travelling by '+esc(via.name):'Waiting in '+esc(at?at.name:'place'))+'</p>'+factsHTML([PARCEL.purchases+' purchases',PARCEL.ordered?'Ordered '+PARCEL.ordered:'','Goods '+num(PARCEL.usd)+' USD'])+
  '<div class="lm-cells"><div class="lm-cell'+(via?'':' lm-gapc')+'"><i class="lm-lbl">Forwarder</i><b>'+(via?esc(via.name):'Not assigned')+'</b></div>'+
  '<button class="lm-cell'+(trk?'':' lm-gapc')+'" data-fillkey="parcel:tracking"><i class="lm-lbl">Tracking</i><b>'+(trk?esc(trk):'Add a number')+'</b></button>'+
  '<div class="lm-cell'+(c?'':' lm-gapc')+'" style="grid-column:1/-1"><i class="lm-lbl">Freight estimate</i><b>'+(c?costText(c):(via?'Needs a rate for '+esc(via.name):'Pick how it travels'))+'</b>'+(c&&c.usd!=null?'<small>'+usdText(c)+'</small>':'')+'</div></div>'+
  '<h3>Send it by</h3><div class="lm-opts">'+PARCEL.options.map(id=>{const r=Rt(id);if(!r)return'';const cc=costAt(r,PARCEL.kg);return'<button class="lm-opt" data-via="'+id+'" aria-pressed="'+(F.via===id)+'">'+icon(val(r,'mode'))+'<span>'+esc(r.name)+'<small>'+((show(r,'days')||{}).t||'days not known')+'</small></span><span>'+(cc?costText(cc):'<span class="lm-g">'+(basis(r)==='m3'?'rate per m³?':'rate?')+'</span>')+'</span></button>'}).join('')+'</div>'+
  (F.via?'<div class="lm-acts"><button class="lm-btn lm-quiet" data-via="">Back to waiting</button></div>':''))}
 function dropHTML(key,label){const b=F.bills[key];return'<label class="lm-drop" data-drop="'+key+'"><input type="file" accept="image/*" hidden>'+icon('photo')+'<span>'+(b?esc(b)+' saved':label)+'</span></label>'}
 function wireDrop(){const d=body.querySelector('.lm-drop');if(!d)return;const inp=d.querySelector('input');
  const take=f=>{if(!f)return;const key=d.dataset.drop,name=f.name||'Photo';set('bill:'+key,'photo',name,f);const u=URL.createObjectURL(f);d.innerHTML='<img src="'+u+'" alt=""><span>'+esc(name)+' saved</span>';const im=d.querySelector('img');im.onload=()=>URL.revokeObjectURL(u);changed()};
  inp.onchange=()=>take(inp.files[0]);
  d.ondragover=e=>{e.preventDefault();d.classList.add('lm-over')};d.ondragleave=()=>d.classList.remove('lm-over');
  d.ondrop=e=>{e.preventDefault();d.classList.remove('lm-over');take(e.dataTransfer.files[0])}}
 function openPaper(k){const b=BORDERS[k],st=F.paper[k]||{};if(!b)return;mark('paper:'+k);
  sheet('<h2>'+esc(b.name)+'</h2><p class="lm-sub">'+esc(b.what)+'</p><div class="lm-fld"><input data-in type="text" placeholder="What you found out" value="'+esc(st.note||'')+'"></div>'+dropHTML('paper-'+k,'Drop a photo of the form')+
  '<div class="lm-acts">'+(st.ok?'<button class="lm-btn lm-quiet" data-paperclear="'+k+'">Back to "to confirm"</button>':'<button class="lm-btn lm-quiet" data-close="1">Cancel</button>')+'<div class="lm-rt2"><button class="lm-btn lm-pri" data-papersave="'+k+'">Confirmed</button></div></div>');wireDrop()}
 function fill(rid,f){const r=Rt(rid);if(!r)return;
  if(f==='paper'){if(r.border)openPaper(r.border);return}
  mark('fill:'+rid+':'+f);
  const cfg={title:LBL[f]+' · '+r.name,sub:(val(r,'from')||'?')+' → '+r.to,key:rid+':'+f,back:rid,cur:val(r,f)};
  if(f==='mode')cfg.type='mode';else if(f==='rate'){cfg.type='rate';cfg.basis=basis(r);cfg.photo=rid}else if(f==='days'){cfg.type='days';cfg.photo=rid}
  else{cfg.type='text';cfg.ph=ASK[f]||'';if(f==='carrier')cfg.photo=rid}
  fillForm(cfg)}
 function fillKey(key,cfg){mark('key:'+key);cfg.key=key;cfg.cur=F.v[key];fillForm(cfg)}
 function fillForm(c){fillCtx=c;let f='';
  if(c.type==='mode')f='<div class="lm-opts" style="margin-top:16px">'+Object.keys(MODES).map(m=>'<button class="lm-opt" data-setmode="'+m+'" aria-pressed="'+(c.cur===m)+'">'+icon(m)+'<span>'+MODES[m]+'</span><span></span></button>').join('')+'</div>';
  else if(c.type==='rate'){const x=c.cur||{};f='<div class="lm-fld"><input data-in type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="'+(x.n!=null?x.n:'')+'"><select data-cur aria-label="Currency">'+CURS.map(k=>'<option'+((x.cur||'Yuan')===k?' selected':'')+'>'+k+'</option>').join('')+'</select><select data-basis aria-label="Per">'+[['kg','per kg'],['m3','per m³']].map(b=>'<option value="'+b[0]+'"'+(c.basis===b[0]?' selected':'')+'>'+b[1]+'</option>').join('')+'</select></div>'}
  else if(c.type==='days')f='<div class="lm-fld"><input data-in type="number" inputmode="numeric" min="0" step="1" placeholder="Days, door to door" value="'+(typeof c.cur==='number'?c.cur:'')+'"></div>';
  else f='<div class="lm-fld"><input data-in type="text" placeholder="'+esc(c.ph||'')+'" value="'+esc(c.cur||'')+'"></div>';
  sheet('<h2>'+esc(c.title)+'</h2><p class="lm-sub">'+esc(c.sub||'')+'</p>'+f+(c.photo?dropHTML(c.photo,'Drop a photo of the bill'):'')+
  '<div class="lm-acts"><button class="lm-btn lm-quiet" data-close="1">Cancel</button><div class="lm-rt2">'+(has(c.key)?'<button class="lm-btn" data-clear="1">Clear</button>':'')+(c.type==='mode'?'':'<button class="lm-btn lm-pri" data-save="1">Save</button>')+'</div></div>');
  wireDrop();const i=body.querySelector('[data-in]');if(i){if(matchMedia('(min-width:760px)').matches)i.focus();i.onkeydown=e=>{if(e.key==='Enter')saveFill()}}}
 function after(){const c=fillCtx;fillCtx=null;changed();if(c&&c.lane)closeSheet();else if(c&&c.back)openRoute(c.back);else if(c&&c.key.indexOf('place:')===0)openPlace(c.key.split(':')[1]);else if(c&&c.key==='parcel:tracking')openParcel();else closeSheet()}
 function saveFill(){const c=fillCtx;if(!c)return;const i=body.querySelector('[data-in]'),raw=i.value.trim();
  if(raw===''){i.focus();return}
  let v=raw;
  if(c.type==='rate'){const n=Number(raw);if(!isFinite(n)||n<0){i.focus();return}v={n,cur:body.querySelector('[data-cur]').value,basis:body.querySelector('[data-basis]').value}}
  else if(c.type==='days'){const n=Number(raw);if(!isFinite(n)||n<0){i.focus();return}v=n}
  setKey(c.key,v);after()}
 function jumpSort(){ui.off=!ui.off;$('[data-lm=off]').innerHTML=offHTML()}
 function runGap(g){const go=g.go||{};
  if(go.lane)pick(go.lane);else if(go.route&&go.field)fill(go.route,go.field);else if(go.route)openRoute(go.route);else if(go.place)openPlace(go.place);
  else if(go.key)fillKey(go.key,{title:go.title||g.label,sub:go.sub||'',type:'text',ph:go.ph||''});
  else if(go.panel){const e=$('[data-lm='+go.panel+']');if(e)e.scrollIntoView({behavior:RM?'auto':'smooth',block:'center'})}}
 function openKey(k){if(k==='parcel:tracking'){if(PARCEL)fillKey(k,{title:'Tracking',sub:num(PARCEL.kg)+' kg from '+PARCEL.seller,type:'text',ph:'Tracking number',photo:'parcel'})}else if(k.indexOf('way:')===0){const p=k.split(':'),l=Ln(p[1]),w=l&&(l.ways||[]).find(x=>wslug(x.name)===p[2]);if(w)fillKey(k,{title:w.name,sub:l.from+' → '+l.to,type:'text',ph:'Used it? How it went, what it cost, who you dealt with'})}else if(k.indexOf('lane:')===0){const l=Ln(k.split(':')[1]);if(l)fillKey(k,{title:l.from+' → '+l.to,sub:l.next||'',type:'text',ph:'What you found out',lane:l.id})}else{const p=Pl(k.split(':')[1]);if(p)fillKey(k,{title:'Hub address · '+p.name,sub:'Where sellers send goods',type:'text',ph:'Address'})}}
 /** Opens the sheet a history step names, without reporting it back. */
 function openStep(id){quiet=true;try{if(!id){closeSheet();return}if(id===cur&&!wrap.hidden)return;const i=id.indexOf(':'),kind=i<0?id:id.slice(0,i),rest=i<0?'':id.slice(i+1);
  if(kind==='route')openRoute(rest);else if(kind==='place')openPlace(rest);else if(kind==='parcel')openParcel();else if(kind==='paper')openPaper(rest);else if(kind==='seller')placeSeller(rest);
  else if(kind==='fill'){const j=rest.lastIndexOf(':');fill(rest.slice(0,j),rest.slice(j+1))}else if(kind==='key')openKey(rest)}finally{quiet=false}}
 function onClick(e){const t=e.target.closest('button,[data-fill]');if(!t||!root.contains(t))return;const d=t.dataset;
  if(t.classList.contains('lm-sh-x')){closeSheet();return}
  if(d.fill){const i=d.fill.lastIndexOf(':');fill(d.fill.slice(0,i),d.fill.slice(i+1))}
  else if(d.fillkey)openKey(d.fillkey);
  else if(d.lane){closeSheet();pick(d.lane)}
  else if(d.grid!==undefined){ui.grid=d.grid==='1';if(opts.onGrid)opts.onGrid(ui.grid);renderPanels()}
  else if(d.pick)pick(d.pick);
  else if(d.go){if(opts.onGo)opts.onGo(d.go)}
  else if(d.panel)runGap({go:{panel:d.panel}});
  else if(d.route)openRoute(d.route);
  else if(d.place)openPlace(d.place);
  else if(d.parcel)openParcel();
  else if(d.paper)openPaper(d.paper);
  else if(d.gap)runGap(GAPS[+d.gap]);
  else if(d.seller)placeSeller(d.seller);
  else if(d.put){set('seller:'+d.s,'place',d.put);changed();openPlace(unplacedId())}
  else if(d.via!==undefined){set('parcel','via',d.via||null);changed();openParcel()}
  else if(d.setmode){setKey(fillCtx.key,d.setmode);after()}
  else if(d.save)saveFill();
  else if(d.clear){setKey(fillCtx.key,null);after()}
  else if(d.close){const c=fillCtx;fillCtx=null;if(c&&c.lane)closeSheet();else if(c&&c.back)openRoute(c.back);else closeSheet()}
  else if(d.papersave){const n=body.querySelector('[data-in]').value.trim();set('border:'+d.papersave,'paper',{ok:true,note:n});changed();closeSheet()}
  else if(d.paperclear){set('border:'+d.paperclear,'paper',null);changed();closeSheet()}
  else if(d.mode&&t.closest('.lm-seg')){ui.mode=d.mode;changed()}
  else if(d.view)flyView(d.view);
  else if(d.zoom)step(+d.zoom);
  else if(d.layer){ui.sellers=!ui.sellers;ui.off=false;t.setAttribute('aria-pressed',ui.sellers);$('[data-lm=off]').innerHTML=offHTML();render()}
 }
 root.addEventListener('click',onClick);
 wrap.querySelector('.lm-sh-back').addEventListener('click',closeSheet);
 const onKey=e=>{if(e.key==='Escape')closeSheet()};document.addEventListener('keydown',onKey);

 /* ---------- the map ---------- */
 const L=land();
 let W=400,H=500,R0=160,V={lon:120,lat:6,R:160},viewName='',E,N,O,cx,cy,R,c=0,b=0,padB=0,insetPad=0,cHi=2.3,RtMax=0,homeIsle=null,Rmin=100,Rmax=1000;
 const wide=()=>W>=560;
 function insetBox(){return wide()?{w:340,h:150,x:W-350,y:H-160}:{w:W-16,h:132,x:8,y:H-140}}
 function target(v){
  if(!v.bounds)return{lon:v.centre?v.centre[0]:120,lat:v.centre?v.centre[1]:6,R:R0*(v.zoom||1)};
  const B=v.bounds,lat=(B[2]+B[3])/2,pad=v.inset===false?0:insetPad;
  return{lon:(B[0]+B[1])/2,lat,R:Math.min(W*.92/(2*Math.sin((B[1]-B[0])/2*D)*Math.cos(lat*D)),(H-pad)*.92/(2*Math.sin((B[3]-B[2])/2*D)))};
 }
 function measure(){
  const r=stage.getBoundingClientRect();W=Math.max(200,Math.round(r.width));H=Math.max(200,Math.round(r.height));
  svg.setAttribute('viewBox','0 0 '+W+' '+H);R0=Math.min(W,H)*.41;
  const home=PLACES.find(p=>p.kind==='home'&&pin(p.id));
  homeIsle=home?L.find(o=>o.box[1]-o.box[0]<4&&inPoly(pin(home.id),o.ll)):null;
  insetPad=homeIsle&&!wide()?142:0;
  const bv=VIEWS.filter(v=>v.bounds).map(v=>target(Object.assign({},v,{inset:false})).R).sort((a,b)=>a-b);
  cHi=bv.length?Math.max(1.5,Math.min(2.3,bv[0]/R0*.8)):2.3;
  RtMax=bv.length>1?bv[bv.length-1]:0;
  Rmin=R0*.8;Rmax=Math.max(R0*6,(bv[bv.length-1]||0)*1.7);
 }
 function frame(){
  const l0=V.lon*D,p0=V.lat*D,sl=Math.sin(l0),cl=Math.cos(l0),sp=Math.sin(p0),cp=Math.cos(p0);
  E=[-sl,cl,0];N=[-sp*cl,-sp*sl,cp];O=[cp*cl,cp*sl,sp];R=V.R;
  const z=R/R0,lo=cHi*.58;c=smooth(Math.log(z/lo)/Math.log(cHi/lo));
  b=RtMax?smooth(Math.log(R/(RtMax*.12))/Math.log(.5/.12)):0;
  padB=insetPad*c*(1-b);cx=W/2;cy=(H-padB)/2;
 }
 function proj(lon,lat,k){k=k||1;const q=Math.cos(lat*D),X=q*Math.cos(lon*D),Y=q*Math.sin(lon*D),Z=Math.sin(lat*D),x=X*E[0]+Y*E[1],y=X*N[0]+Y*N[1]+Z*N[2],z=X*O[0]+Y*O[1]+Z*O[2];return[cx+R*k*x,cy-R*k*y,z,z>0||Math.hypot(x,y)*k>1]}
 function inv(px,py){const a=(px-cx)/R,bb=(cy-py)/R,q=a*a+bb*bb;if(q>=.98)return null;const z=Math.sqrt(1-q),X=a*E[0]+bb*N[0]+z*O[0],Y=a*E[1]+bb*N[1]+z*O[1],Z=bb*N[2]+z*O[2];return[Math.atan2(Y,X)/D,Math.asin(Z)/D]}
 const on=(p,m)=>p[3]&&p[0]>m&&p[0]<W-m&&p[1]>m&&p[1]<H-padB-m;
 function landD(){let d='';for(const P of L){const a=P.v,n=a.length/3;let s='',front=0,x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(let i=0;i<n;i++){const X=a[i*3],Y=a[i*3+1],Z=a[i*3+2];let x=X*E[0]+Y*E[1],y=X*N[0]+Y*N[1]+Z*N[2];const z=X*O[0]+Y*O[1]+Z*O[2];
   if(z<0){const l=Math.hypot(x,y)||1;x/=l;y/=l}else front++;
   const sx=cx+R*x,sy=cy-R*y;if(sx<x0)x0=sx;if(sx>x1)x1=sx;if(sy<y0)y0=sy;if(sy>y1)y1=sy;s+=(i?'L':'M')+f1(sx)+','+f1(sy)}
  if(!front||x1<-20||x0>W+20||y1<-20||y0>H+20)continue;d+=s+'Z'}return d}
 /* routes */
 let GEOM={};
 function buildGeom(){GEOM={};ROUTES.forEach(r=>{
  if(PLACES.some(p=>p.kind==='forwarder'&&p.route===r.id))return;
  if(r.path&&r.path.length>1){GEOM[r.id]={f:t=>cat(r.path,t),h:r.lift!=null?r.lift:.03,n:48,at:r.at!=null?r.at:.5,a:r.a};return}
  const a=pin(r.a),bb=pin(r.b);if(!a||!bb)return;
  const A=vec(a[0],a[1]),B=vec(bb[0],bb[1]),w=Math.acos(Math.max(-1,Math.min(1,A[0]*B[0]+A[1]*B[1]+A[2]*B[2])));
  GEOM[r.id]={f:t=>gc(a,bb,t),h:r.lift!=null?r.lift:Math.min(.3,w*.12),n:w>1?96:48,at:r.at!=null?r.at:.5,a:r.a}})}
 function rp(id,t){const g=GEOM[id],ll=g.f(t);return proj(ll[0],ll[1],1+g.h*Math.sin(Math.PI*t))}
 let SPAN={},parcelHit=null,FWD={};
 const chip=(m,col,solid,r)=>{r=r||11;const s=r/11*.6;return'<circle class="lm-ring" r="'+r+'" style="fill:var(--lm-bg);stroke:'+col+'" stroke-width="1.4"'+(solid?'':' stroke-dasharray="2.5 2.5"')+'/>'+(m?'<g transform="translate('+f1(-12*s)+','+f1(-12*s)+') scale('+s.toFixed(3)+')" fill="none" style="stroke:'+col+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+iconInner(m)+'</g>':'<text text-anchor="middle" y="5" style="font-family:var(--lm-fd);font-size:var(--lm-px-16);fill:'+col+'">?</text>')};
 const hit=(attr,label,x,y,inner,r,extra)=>'<g class="lm-hit" '+attr+' tabindex="0" role="button" aria-label="'+esc(label)+'" transform="translate('+f1(x)+','+f1(y)+')"'+(extra||'')+'><circle r="'+(r||22)+'" fill="transparent"/>'+inner+'</g>';
 function lineHTML(d,r,w){const m=val(r,'mode'),k=known(r,'rate'),col=mc(m);
  if(!m)return'<path d="'+d+'" fill="none" style="stroke:var(--lm-bg)" stroke-width="'+f1(w+1.5)+'" stroke-linecap="round" opacity=".7"/><path d="'+d+'" fill="none" style="stroke:var(--lm-none)" stroke-width="'+f1(Math.max(1.3,w*.5))+'" stroke-linecap="round" stroke-dasharray="1 '+f1(3+w)+'"/>';
  return'<path d="'+d+'" fill="none" style="stroke:var(--lm-bg)" stroke-width="'+f1(w+2.4)+'" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="'+d+'" fill="none" style="stroke:'+col+'" stroke-width="'+f1(w)+'" stroke-linecap="round" stroke-linejoin="round"/>'+(k?'':'<path d="'+d+'" fill="none" style="stroke:var(--lm-bg)" stroke-width="'+f1(w*.48)+'" stroke-linecap="round" stroke-linejoin="round"/>')}

 function render(){
  if(dead)return;frame();
  const diag=Math.hypot(W,H)/2+8,far=R>diag*1.02;let a='',bh='';const boxes=[];
  const free=(x0,y0,x1,y1)=>{if(x0<3||x1>W-3||y0<3||y1>H-padB-2)return false;for(const q of boxes)if(!(x1<q[0]||x0>q[2]||y1<q[1]||y0>q[3]))return false;boxes.push([x0,y0,x1,y1]);return true};
  svg.style.touchAction=c>.5?'none':'pan-y';
  /* sky and sphere */
  a+='<rect width="'+W+'" height="'+H+'" style="fill:var(--lm-sea)"/>';
  if(!far){a+='<g opacity="'+f1(1-c)+'">'+STARS+'</g><circle cx="'+f1(cx)+'" cy="'+f1(cy)+'" r="'+f1(R+8)+'" style="fill:var(--lm-cobalt)" opacity=".28" filter="url(#'+uid+'bl)"/>'}
  a+=R<diag*5?'<circle cx="'+f1(cx)+'" cy="'+f1(cy)+'" r="'+f1(R)+'" fill="url(#'+uid+'oc)"/>':'<rect width="'+W+'" height="'+H+'" style="fill:var(--lm-sea2)" opacity=".55"/>';
  /* graticule */
  const half=Math.asin(Math.min(1,diag/R))/D,dpp=57.3/R,stepG=[30,10,5,2,1,.5,.2].find(s=>s/dpp<=230)||.2;
  const la0=Math.max(-80,Math.floor((V.lat-half)/stepG)*stepG),la1=Math.min(80,Math.ceil((V.lat+half)/stepG)*stepG),lspan=Math.min(180,half/Math.max(.2,Math.cos(V.lat*D)));
  const lo0=Math.floor((V.lon-lspan)/stepG)*stepG,lo1=Math.ceil((V.lon+lspan)/stepG)*stepG;let g='',deg='';
  const fmt=(v,p,n)=>{const s=stepG<1?Math.abs(v).toFixed(1):String(Math.round(Math.abs(v)));return Math.abs(v)<1e-9?'0°':s+'°'+(v>0?p:n)};
  for(let lon=lo0;lon<=lo1+1e-9&&lon<lo0+360;lon+=stepG){let pen=false;const st=(la1-la0)/24;for(let lat=la0;lat<=la1+1e-9;lat+=st){const p=proj(lon,lat);if(p[2]>0){g+=(pen?'L':'M')+f1(p[0])+','+f1(p[1]);pen=true}else pen=false}
   if(c>.5){const p=proj(lon,V.lat),w=((lon+540)%360)-180;if(p[2]>0&&p[0]>(wide()?190:175)&&p[0]<W-46)deg+='<text class="lm-deg" x="'+f1(p[0]+4)+'" y="17">'+fmt(w,'E','W')+'</text>'}}
  for(let lat=la0;lat<=la1+1e-9;lat+=stepG){let pen=false;const st=(lo1-lo0)/36;for(let lon=lo0;lon<=lo1+1e-9;lon+=st){const p=proj(lon,lat);if(p[2]>0){g+=(pen?'L':'M')+f1(p[0])+','+f1(p[1]);pen=true}else pen=false}
   if(c>.5){const p=proj(V.lon,lat);if(p[1]>34&&p[1]<H-padB-12)deg+='<text class="lm-deg" x="'+(W-9)+'" y="'+f1(p[1]-4)+'" text-anchor="end">'+fmt(lat,'N','S')+'</text>'}}
  a+='<path d="'+g+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity="'+f1(.1+.04*c)+'" stroke-width=".7"/>';
  /* rhumb lines and rose */
  const rose=[wide()?58:44,H-padB-(wide()?62:50)];
  if(c>.02){let rl='';for(let i=0;i<16;i++){const an=i*Math.PI/8;rl+='M'+rose[0]+','+f1(rose[1])+'L'+f1(rose[0]+Math.cos(an)*(W+H))+','+f1(rose[1]+Math.sin(an)*(W+H))}a+='<path d="'+rl+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity="'+(.07*c).toFixed(3)+'" stroke-width=".6"/>'}
  /* land: water lines, body, hatching, coast */
  const ld=landD(),hw=Math.max(2.5,Math.min(9,R/50));
  gDefs.innerHTML=DEFS+'<path id="'+uid+'ld" d="'+ld+'"/>';
  const use=s=>'<use href="#'+uid+'ld" '+s+'/>';
  a+=use('fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".1" stroke-width="'+f1(hw)+'" stroke-linejoin="round"')+use('fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".16" stroke-width="'+f1(hw/2)+'" stroke-linejoin="round"')+
   use('style="fill:var(--lm-land)"')+use('fill="url(#'+uid+'ht)" style="stroke:var(--lm-coast)" stroke-width="'+f1(.8+.2*c)+'" stroke-linejoin="round"');
  if(!far)a+='<circle cx="'+f1(cx)+'" cy="'+f1(cy)+'" r="'+f1(R)+'" fill="none" style="stroke:var(--lm-coast)" stroke-opacity=".8" stroke-width="1.1"/><circle cx="'+f1(cx)+'" cy="'+f1(cy)+'" r="'+f1(R+4.5)+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".4" stroke-width=".6"/>';
  /* sea names */
  SEAS.forEach(s=>{const o=s.lv==='g'?(1-c)*.75:s.lv==='c'?c*(1-b)*.7:b*.7;if(o<.05)return;const p=proj(s.ll[0],s.ll[1]);if(p[2]<.25||p[0]<-60||p[0]>W+60||p[1]<0||p[1]>H)return;
   a+='<text class="lm-sea" text-anchor="middle" opacity="'+o.toFixed(2)+'" style="font-size:'+s.fs+'px" transform="translate('+f1(p[0])+','+f1(p[1])+')'+(s.rot?' rotate('+s.rot+')':'')+'">'+s.t+'</text>'});
  /* compass rose */
  if(c>.05){let cr='<g opacity="'+c.toFixed(2)+'" transform="translate('+rose[0]+','+f1(rose[1])+') scale('+(wide()?1.15:.92)+')"><circle r="25" style="fill:var(--lm-bg);stroke:var(--lm-cobalt)" stroke-opacity=".5" stroke-width=".7"/><circle r="20" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".3" stroke-width=".5" stroke-dasharray="1 3"/>';
   for(let i=0;i<8;i++){const lg=i%2===0,col=lg?'var(--lm-ink)':'var(--lm-cobalt)';cr+='<path transform="rotate('+(i*45)+')" d="M0,'+(lg?-24:-14)+'L'+(lg?4:3)+',0L0,0Z" style="fill:'+col+'"/><path transform="rotate('+(i*45)+')" d="M0,'+(lg?-24:-14)+'L'+(lg?-4:-3)+',0L0,0Z" style="fill:var(--lm-land);stroke:'+col+'" stroke-width=".5"/>'}
   a+=cr+'<text y="-29" text-anchor="middle" style="font-family:var(--lm-fd);font-size:var(--lm-px-13);font-style:italic">N</text></g>'}
  /* forwarders: moons in the sky that come down as ships on the chart */
  FWD={};const fw=PLACES.filter(p=>p.kind==='forwarder');let fwH='',fwLinks='';
  const homeP=PLACES.find(p=>p.kind==='home'&&pin(p.id)),hp=homeP?proj(pin(homeP.id)[0],pin(homeP.id)[1]):null;
  fw.forEach((p,i)=>{const r=Rt(p.route),k=r&&known(r,'rate'),left=i%2===0,corner=[left?26:W-26,28+Math.floor(i/2)*44];let x=corner[0],y=corner[1],sea=null;
   if(p.sea){sea=proj(p.sea[0],p.sea[1]);if(c>0){x=lerp(corner[0],sea[0],c);y=lerp(corner[1],sea[1],c)}}
   FWD[p.id]=[x,y];const col=k?'var(--lm-ink)':'var(--lm-gap)',hubK=F.v['place:'+p.id+':hub'],side=c>.5?(p.label==='l'?-1:1):(left?1:-1),anc=side>0?'start':'end';
   const vis=x>-30&&x<W+30&&y>-30&&y<H-padB+10;if(!vis)return;
   if(hp&&c>.3&&hp[2]>0&&r){const mx=(x+hp[0])/2+(hp[1]-y)*.12,my=(y+hp[1])/2+(x-hp[0])*.12;fwLinks+='<path class="lm-rt" opacity="'+f1((dim(r)?.13:.8)*c)+'" d="M'+f1(x)+','+f1(y)+'Q'+f1(mx)+','+f1(my)+' '+f1(hp[0])+','+f1(hp[1])+'" fill="none" style="stroke:var(--lm-none)" stroke-width="1.5" stroke-linecap="round" stroke-dasharray="1 5"/>'}
   fwH+='<g class="lm-rt" opacity="'+(r&&dim(r)?.25:1)+'">'+hit('data-place="'+p.id+'"',p.name,x,y,'<g'+(c>.9&&!RM?' class="lm-bob"':'')+'><circle class="lm-ring" r="'+f1(lerp(9,12,c))+'" style="fill:var(--lm-bg);stroke:'+col+'" stroke-width="1.3"'+(k?'':' stroke-dasharray="2.5 2.5"')+'/><circle cx="-2.5" cy="-2" r="2" style="fill:'+col+'" opacity="'+f1(.6*(1-c))+'"/><circle cx="3" cy="3" r="1.1" style="fill:'+col+'" opacity="'+f1(.4*(1-c))+'"/><g opacity="'+f1(c)+'" transform="translate(-8.4,-8.6) scale(.7)" fill="none" style="stroke:'+col+'" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+iconInner('boat')+'</g></g><text class="lm-pl" x="'+side*16+'" y="1" text-anchor="'+anc+'" style="font-size:var(--lm-px-15)">'+esc(p.name)+'</text><text class="lm-pls" x="'+side*16+'" y="14" text-anchor="'+anc+'" style="fill:var(--lm-gap)!important">'+(hubK?'hub charted':'hub not charted')+'</text>',24)+'</g>'});
  a+=fwLinks;
  /* routes */
  SPAN={};const w=lerp(3.4,6,c),meds=[];
  Object.keys(GEOM).forEach(id=>{const r=Rt(id),G=GEOM[id];let d='',pen=false,span=0,last=null;
   const nn=b>.25?G.n*5:G.n;for(let i=0;i<=nn;i++){const p=rp(id,i/nn);if(p[3]){d+=(pen?'L':'M')+f1(p[0])+','+f1(p[1]);if(pen&&last)span+=Math.hypot(p[0]-last[0],p[1]-last[1]);pen=true;last=p}else{pen=false;last=null}}
   SPAN[id]=span;if(!d||span<14)return;
   a+='<g class="lm-rt" opacity="'+(dim(r)?.13:1)+'">'+lineHTML(d,r,w)+'</g>';
   if(!(span>.85*R||(c>.5&&span>70)))return;
   let p=rp(id,G.at);
   if(!on(p,18)){p=null;const s=pin(G.a);if(s){const sp=proj(s[0],s[1]);if(on(sp,0)){const want=Math.min(W,H-padB)*.3;for(let t=1e-5;t<1;t*=1.5){const q=rp(id,t);if(Math.hypot(q[0]-sp[0],q[1]-sp[1])>=want){if(on(q,18))p=q;break}}}}}
   if(p)meds.push({r,p})});
  /* places */
  const order=PLACES.filter(p=>pin(p.id)&&p.kind!=='forwarder').sort((x,y)=>{const rk=p=>p.kind==='home'?0:p.kind==='dest'?1:2;return rk(x)-rk(y)||((y.sellers||[]).length-(x.sellers||[]).length)});
  let marks='',labels='';const firstHome=homeP&&homeP.id;
  if(PARCEL&&!F.via&&pin(PARCEL.at)){const g=proj(pin(PARCEL.at)[0],pin(PARCEL.at)[1]),x=g[0]-lerp(11,20,c),y=g[1]-lerp(13,31,c);if(g[2]>.04)boxes.push(c>.5?[x-36,y-42,x+36,y+12]:[x-64,y-13,x+12,y+14])}
  /* medallions first, so labels give way to them */
  let medH='';
  meds.forEach(o=>{const r=o.r,p=o.p,m=val(r,'mode'),k=known(r,'rate'),sc=shortCost(r),t=sc||(m?'rate?':'');
   if(!free(p[0]-12,p[1]-12,p[0]+12,p[1]+12))return;
   let tag='';if(t&&c>.5){const tw=t.length*6.4;if(free(p[0]-tw/2,p[1]+15,p[0]+tw/2,p[1]+29))tag='<text class="lm-tag" text-anchor="middle" y="26"'+(sc?'':' style="fill:var(--lm-gap)"')+'>'+esc(t)+'</text>'}
   medH+='<g class="lm-rt" opacity="'+(dim(r)?.13:1)+'">'+hit('data-route="'+r.id+'"',r.name,p[0],p[1],chip(m,m?mc(m):'var(--lm-gap)',!!(m&&k))+tag)+'</g>'});
  order.forEach(p=>{const ll=pin(p.id),q=proj(ll[0],ll[1]);if(q[2]<.04)return;
   const near=p.near||(p.kind==='home'&&p.id!==firstHome);if(near&&b<.5)return;
   if(q[0]<-20||q[0]>W+20||q[1]<-20||q[1]>H-padB+20)return;
   const home=p.kind==='home',dest=p.kind==='dest',src=p.kind==='source',n=sellersOf(p.id).length;
   const name=(b<.5&&p.short)||p.name,pos=LPOS[c<.5&&!dest&&!home?'r':(p.label||'r')]||LPOS.r;
   let inner;
   if(home)inner='<circle class="lm-ring" r="'+f1(lerp(6,8.5,c))+'" style="fill:var(--lm-bg);stroke:var(--lm-ink)"/><circle r="'+f1(lerp(3,4,c))+'" style="fill:'+(p.id===firstHome?'var(--lm-hand)':'var(--lm-ink)')+'"/>';
   else if(dest&&!p.near)inner='<circle class="lm-ring" r="5" style="fill:var(--lm-bg);stroke:var(--lm-gap)" stroke-width="1.4"/>';
   else if(dest)inner=chip('hand','var(--lm-hand)',true,10);
   else inner='<circle class="lm-ring" r="7" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity="'+f1(.5*c)+'"/><circle r="'+f1(lerp(2.6,3.4,c))+'" style="fill:var(--lm-ink)"/><circle r="1.3" style="fill:var(--lm-bg)" opacity="'+f1(c)+'"/>';
   let lab='';const fs=home&&b<.5?19:16,tw=name.length*fs*.47,lx=pos[0]+(home&&pos[2]==='start'?3:home&&pos[2]==='end'?-3:0),x0=q[0]+(pos[2]==='start'?lx:pos[2]==='end'?lx-tw:-tw/2),ly=q[1]+pos[1];
   const always=c>.6&&(src||home||dest);
   if(always||free(x0,ly-12,x0+tw,ly+4)){if(always)boxes.push([x0,ly-12,x0+tw,ly+4]);
    lab='<text class="lm-pl" x="'+f1(lx)+'" y="'+f1(pos[1])+'" text-anchor="'+pos[2]+'" style="font-size:'+fs+'px'+(home&&b<.5?';font-style:italic':'')+'">'+esc(name)+'</text>';
    if(src&&ui.sellers&&c>.6){const st=n+' seller'+(n===1?'':'s'),sw=st.length*5.6,sx=q[0]+(pos[2]==='start'?lx:pos[2]==='end'?lx-sw:-sw/2);if(free(sx,ly+5,sx+sw,ly+15))lab+='<text class="lm-pls" x="'+f1(lx)+'" y="'+f1(pos[1]+12.5)+'" text-anchor="'+pos[2]+'">'+st+'</text>'}}
   marks+=hit('data-place="'+p.id+'"',p.name,q[0],q[1],inner+lab)});
  a+=medH+marks+fwH;
  /* above the moving tokens: corner pieces, inset, frame */
  const tb=PLACES.find(p=>p.kind==='online');
  if(tb){const x=lerp(46,wide()?150:136,c),y=lerp(H-34,32,c);bh+=hit('data-place="'+tb.id+'"',tb.name,x,y,'<rect class="lm-ring" x="-34" y="-17" width="68" height="34" rx="17" style="fill:var(--lm-bg);stroke:var(--lm-cobalt)" stroke-opacity=".7"/><text class="lm-pl" text-anchor="middle" y="1" style="font-size:var(--lm-px-15);stroke:none">'+esc(tb.name)+'</text><text text-anchor="middle" y="12" style="font-size:var(--lm-px-11);fill:var(--lm-sec)">online</text>',26)}
  const un=ui.sellers?toSort().length:0;
  if(un){const lab=un+(un===1?' seller':' sellers')+' off the chart',x=W-16,y=H-padB-20;
   bh+=hit('data-sortjump="1" aria-expanded="'+ui.off+'"',lab,x,y,'<rect x="'+f1(-lab.length*6.2-26)+'" y="-16" width="'+f1(lab.length*6.2+30)+'" height="30" fill="transparent"/><path transform="translate('+f1(-lab.length*6.2-12)+',-1)" d="M0,-3.5L3.5,0L0,3.5L-3.5,0Z" style="fill:var(--lm-gap)"/><text text-anchor="end" y="4" style="font-size:var(--lm-px-12_5);fill:var(--lm-gap);paint-order:stroke;stroke:var(--lm-bg);stroke-width:3px">'+lab+'</text>',34)}
  const io=c*(1-b);
  if(homeIsle&&io>.02)bh+=insetHTML(io,hp);
  if(c>.02)bh+='<g opacity="'+c.toFixed(2)+'" style="pointer-events:none"><rect x=".5" y=".5" width="'+(W-1)+'" height="'+(H-1)+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".55" stroke-width=".8"/><rect x="4" y="4" width="'+(W-8)+'" height="'+(H-8)+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".22" stroke-width=".5"/>'+deg+'</g>';
  gA.innerHTML=a;gB.innerHTML=bh;fx(performance.now());
  viewsEl.querySelectorAll('[data-view]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.view===viewName));
 }
 function insetHTML(op,hp){
  const B=insetBox(),isl=homeIsle,bw=isl.box[1]-isl.box[0],bhh=isl.box[3]-isl.box[2],clat=(isl.box[2]+isl.box[3])/2,clon=(isl.box[0]+isl.box[1])/2,kx=Math.cos(clat*D);
  const s=Math.min(B.w*.36/(bw*kx),B.h*.6/bhh),ox=B.x+B.w*.5,oy=B.y+B.h*.5;
  const P=ll=>[ox+(ll[0]-clon)*s*kx,oy-(ll[1]-clat)*s];
  let h='<g opacity="'+op.toFixed(2)+'"'+(op<.5?' style="pointer-events:none"':'')+'>';
  if(hp&&hp[2]>0&&hp[1]<B.y-6)h+='<line x1="'+f1(hp[0])+'" y1="'+f1(hp[1]+9)+'" x2="'+f1(Math.max(B.x+10,Math.min(B.x+B.w-10,hp[0])))+'" y2="'+B.y+'" style="stroke:var(--lm-cobalt)" stroke-opacity=".55" stroke-width=".7" stroke-dasharray="1 3"/>';
  const home=PLACES.find(p=>p.kind==='home'),hv=VIEWS.filter(v=>v.bounds).pop();
  h+='<g class="lm-hit" '+(hv?'data-view="'+hv.id+'" tabindex="0" role="button" aria-label="Zoom to '+esc(hv.label)+'"':'')+'><rect class="lm-ring" x="'+B.x+'" y="'+B.y+'" width="'+B.w+'" height="'+B.h+'" style="fill:var(--lm-bg);stroke:var(--lm-cobalt)" stroke-opacity=".6" stroke-width=".8"/><rect x="'+(B.x+3)+'" y="'+(B.y+3)+'" width="'+(B.w-6)+'" height="'+(B.h-6)+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".25" stroke-width=".5"/>';
  const d='M'+isl.ll.map(q=>P(q).map(f1).join(',')).join('L')+'Z';
  h+='<path d="'+d+'" fill="none" style="stroke:var(--lm-cobalt)" stroke-opacity=".14" stroke-width="8" stroke-linejoin="round"/><path d="'+d+'" style="fill:var(--lm-land)"/><path d="'+d+'" fill="url(#'+uid+'ht)" style="stroke:var(--lm-coast)" stroke-width="1" stroke-linejoin="round"/>';
  h+='<text class="lm-sea" x="'+(B.x+14)+'" y="'+(B.y+23)+'" style="letter-spacing:.3em">'+esc(((home&&home.short)||'').toUpperCase())+'</text></g>';
  const homes=PLACES.filter(p=>p.kind==='home'&&pin(p.id)),ids=homes.map(p=>p.id),from=home?P(pin(home.id)):[ox,oy];
  const slots=[[B.x+50,B.y+B.h-50,0,44],[B.x+B.w-30,B.y+38,6,-12],[B.x+B.w-52,B.y+B.h-20,18,16]];
  let lines='',tops='';
  ROUTES.filter(r=>ids.indexOf(r.a)>=0).slice(0,3).forEach((r,i)=>{const to=slots[i],m=val(r,'mode'),k=known(r,'rate'),cxp=(from[0]+to[0])/2+to[2],cyp=Math.min(B.y+B.h-5,(from[1]+to[1])/2+to[3]);
   const dd='M'+f1(from[0])+','+f1(from[1])+'Q'+f1(cxp)+','+f1(cyp)+' '+f1(to[0])+','+f1(to[1]),o=dim(r)?.13:1;
   lines+='<g class="lm-rt" opacity="'+o+'"><path id="'+uid+'in'+i+'" d="'+dd+'" fill="none"/>'+lineHTML(dd,r,2.4)+(m&&!dim(r)&&!RM?'<circle r="3.4" style="fill:var(--lm-ink);stroke:var(--lm-bg)" stroke-width="1.2"><animateMotion dur="7s" repeatCount="indefinite"><mpath href="#'+uid+'in'+i+'"/></animateMotion></circle>':'')+'</g>';
   const t=i?.42:.55,mx=(1-t)*(1-t)*from[0]+2*t*(1-t)*cxp+t*t*to[0],my=(1-t)*(1-t)*from[1]+2*t*(1-t)*cyp+t*t*to[1],sc=shortCost(r),tg=sc||(m?'rate?':''),dp=Pl(r.b)||{},lab=dp.to||dp.name||r.to;
   tops+='<g class="lm-rt" opacity="'+o+'">'+hit('data-route="'+r.id+'"',r.name,mx,my,chip(m,m?mc(m):'var(--lm-gap)',!!(m&&k),10)+(tg?'<text class="lm-tag" text-anchor="middle" y="-15"'+(sc?'':' style="fill:var(--lm-gap)"')+'>'+esc(tg)+'</text>':''),20)+'</g>';
   if(i===0)tops+=hit('data-place="'+r.b+'"',lab,to[0],to[1],'<circle class="lm-ring" r="5" style="fill:var(--lm-bg);stroke:'+mc(m)+'" stroke-width="1.4"/><text class="lm-pl" y="22" text-anchor="middle" style="font-size:var(--lm-px-15)">'+esc(lab)+'</text>');
   else tops+=hit('data-place="'+r.b+'"',lab,to[0],to[1],'<path d="M-6,-5L4,0L-6,5" fill="none" style="stroke:var(--lm-gap)" stroke-width="1.4" transform="rotate('+(i===1?-8:35)+')"/><text class="lm-pl" x="'+(i===1?10:-12)+'" y="'+(i===1?-11:4)+'" text-anchor="end" style="font-size:var(--lm-px-15)">'+esc(lab)+'</text>')});
  h+=lines;
  homes.forEach((p,i)=>{const q=P(pin(p.id));h+=hit('data-place="'+p.id+'"',p.name,q[0],q[1],'<circle class="lm-ring" r="7" style="fill:var(--lm-bg);stroke:var(--lm-ink)"/><circle r="3.2" style="fill:'+(i===0?'var(--lm-hand)':'var(--lm-ink)')+'"/><text class="lm-pl" x="'+(i?-11:2)+'" y="'+(i?5:-13)+'" text-anchor="'+(i?'end':'middle')+'" style="font-size:var(--lm-px-15)">'+esc(p.name)+'</text>')});
  return h+tops+'</g>';
 }
 function fx(now){
  if(dead)return;const T=RM?4.2:now/1000;let h='';
  Object.keys(GEOM).forEach(id=>{const r=Rt(id),m=val(r,'mode');if(!m||dim(r)||!(SPAN[id]>46))return;const k=known(r,'rate'),col=mc(m),dur=(m==='boat'?26:m==='air'?10:m==='hand'?7:14),n=k&&SPAN[id]>120?2:1;
   for(let i=0;i<n;i++){const t=((T/dur)+i/2+.13)%1,p=rp(id,t);if(!on(p,-12))continue;
    const rr=lerp(2.7,4.3,c);h+=(k?'<circle cx="'+f1(p[0])+'" cy="'+f1(p[1])+'" r="'+f1(rr*2.2)+'" style="fill:'+col+'" opacity=".28"/>':'')+'<circle cx="'+f1(p[0])+'" cy="'+f1(p[1])+'" r="'+f1(k?rr:rr*.85)+'" style="fill:'+(k?'var(--lm-ink)':'var(--lm-bg)')+';stroke:'+(k?'var(--lm-bg)':col)+'" stroke-width="'+f1(lerp(.7,1.4,c))+'"/>'}});
  parcelHit=null;
  if(PARCEL){const via=F.via;let pp=null,wait=false;
   if(via&&GEOM[via]){pp=rp(via,RM?.3:(T/14)%1)}
   else if(via&&FWD[via]){pp=[FWD[via][0]+20,FWD[via][1]+18,1,true]}
   else if(via){const pl=PLACES.find(p=>p.route===via);if(pl&&FWD[pl.id])pp=[FWD[pl.id][0]+(FWD[pl.id][0]>W/2?-20:20),FWD[pl.id][1]+20,1,true]}
   else{const ll=pin(PARCEL.at);if(ll){const g=proj(ll[0],ll[1]);pp=[g[0]-lerp(11,20,c),g[1]-lerp(13,31,c),g[2],g[2]>.04];wait=true}}
   if(pp&&pp[3]&&pp[0]>-10&&pp[0]<W+10&&pp[1]>-10&&pp[1]<H-padB+6){const x=pp[0],y=pp[1],rr=lerp(8,10.5,c),u=RM?.35:(T/2.2)%1;parcelHit={x,y};
    h+='<circle cx="'+f1(x)+'" cy="'+f1(y)+'" r="'+f1(rr+u*16)+'" fill="none" style="stroke:var(--lm-parcel)" stroke-width="1.2" opacity="'+(.9*(1-u)).toFixed(2)+'"/><circle cx="'+f1(x)+'" cy="'+f1(y)+'" r="'+f1(rr)+'" style="fill:var(--lm-parcel);stroke:var(--lm-bg)" stroke-width="1.2"/><g transform="translate('+f1(x-rr*.66)+','+f1(y-rr*.66)+') scale('+(rr*.055).toFixed(3)+')" fill="none" style="stroke:var(--lm-bg)" stroke-width="2" stroke-linejoin="round">'+iconInner('box')+'</g>';
    if(wait&&b<.5)h+=c>.5?'<text class="lm-tag" x="'+f1(x)+'" y="'+f1(y-rr-18)+'" text-anchor="middle" style="fill:var(--lm-parcel);font-size:var(--lm-px-12_5)">'+num(PARCEL.kg)+' kg</text><text class="lm-pls" x="'+f1(x)+'" y="'+f1(y-rr-6)+'" text-anchor="middle" style="fill:var(--lm-parcel)!important">no forwarder</text>':'<text class="lm-tag" x="'+f1(x-rr-5)+'" y="'+f1(y+4)+'" text-anchor="end" style="fill:var(--lm-parcel);font-size:var(--lm-px-12_5)">'+num(PARCEL.kg)+' kg</text>'}}
  gFx.innerHTML=h;
 }
 let STARS='',DEFS='';
 function statics(){let s=7,h='';const rnd=()=>(s=(s*16807)%2147483647)/2147483647;for(let i=0;i<Math.round(W*H/2600);i++)h+='<circle cx="'+f1(rnd()*W)+'" cy="'+f1(rnd()*H)+'" r="'+(rnd()*.8+.3).toFixed(2)+'" style="fill:var(--lm-ink)" opacity="'+(rnd()*.5+.12).toFixed(2)+'"/>';STARS=h;
  DEFS='<radialGradient id="'+uid+'oc" cx="42%" cy="36%" r="72%"><stop offset="0" style="stop-color:var(--lm-sea2)"/><stop offset=".7" style="stop-color:var(--lm-bg)"/><stop offset="1" style="stop-color:var(--lm-sea)"/></radialGradient><filter id="'+uid+'bl" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="10"/></filter><pattern id="'+uid+'ht" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="5" style="stroke:var(--lm-cobalt)" stroke-width=".6" stroke-opacity=".24"/></pattern>'}

 /* ---------- moving about ---------- */
 let flyRaf=0,loopRaf=0,lastFx=0;
 const clampV=()=>{V.R=Math.max(Rmin,Math.min(Rmax,V.R));V.lat=Math.max(-78,Math.min(78,V.lat));V.lon=((V.lon+540)%360)-180};
 function flyTo(t,name){cancelAnimationFrame(flyRaf);viewName=name||'';
  if(RM){V={lon:t.lon,lat:t.lat,R:t.R};clampV();render();return}
  const from=Object.assign({},V),dl=((t.lon-from.lon+540)%360)-180,lr=Math.log(t.R/from.R),dur=Math.min(1700,650+Math.abs(lr)*260+Math.abs(dl)*3),t0=performance.now(),kin=1+Math.abs(lr)*1.1;
  (function stepF(now){const u=Math.min(1,(now-t0)/dur),e=u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,ec=lr>0?1-Math.pow(1-e,kin):Math.pow(e,kin);
   V.lon=from.lon+dl*ec;V.lat=from.lat+(t.lat-from.lat)*ec;V.R=from.R*Math.exp(lr*e);render();if(u<1&&!dead)flyRaf=requestAnimationFrame(stepF)})(t0)}
 function flyView(id){const v=VIEWS.find(x=>x.id===id);if(v)flyTo(target(v),id)}
 function step(dir){const ts=VIEWS.filter((v,i)=>i===0||v.bounds).map(v=>({id:v.id,t:target(v)})).sort((x,y)=>x.t.R-y.t.R);
  const nx=dir>0?ts.find(o=>o.t.R>V.R*1.15):ts.slice().reverse().find(o=>o.t.R<V.R/1.15);
  if(nx)flyTo(nx.t,nx.id);else flyTo({lon:V.lon,lat:V.lat,R:Math.max(Rmin,Math.min(Rmax,V.R*(dir>0?1.5:1/1.5)))},'')}
 function zoomAt(px,py,nr){frame();const ll=inv(px,py);V.R=Math.max(Rmin,Math.min(Rmax,nr));
  if(ll)for(let i=0;i<3;i++){frame();const q=inv(px,py);if(!q)break;V.lon+=((ll[0]-q[0]+540)%360)-180;V.lat+=ll[1]-q[1];clampV()}
  viewName='';render()}
 function placeTap(id){const p=Pl(id),ll=pin(id);
  if(ll&&(p.kind==='home'||p.kind==='source')){const inB=v=>v.bounds&&ll[0]>=v.bounds[0]&&ll[0]<=v.bounds[1]&&ll[1]>=v.bounds[2]&&ll[1]<=v.bounds[3];
   const cs=VIEWS.filter(inB).map(v=>({id:v.id,t:target(v)})).filter(o=>o.t.R>V.R*1.3).sort((x,y)=>x.t.R-y.t.R);
   if(cs.length){const o=p.kind==='home'?cs[cs.length-1]:cs[0];flyTo(o.t,o.id);return}}
  openPlace(id)}
 function act(t){const d=t.dataset;if(d.view)flyView(d.view);else if(d.sortjump)jumpSort();else if(d.parcel)openParcel();else if(d.route)openRoute(d.route);else if(d.place)placeTap(d.place)}
 const pts=new Map();let down=null,pinch=null;
 const local=e=>{const r=svg.getBoundingClientRect();return[(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]};
 function pDown(e){if(e.button>0)return;pts.set(e.pointerId,[e.clientX,e.clientY]);try{svg.setPointerCapture(e.pointerId)}catch(_){}
  if(pts.size===1){down={x:e.clientX,y:e.clientY,lon:V.lon,lat:V.lat,moved:false,mouse:e.pointerType!=='touch'}}
  else if(pts.size===2){const a=[...pts.values()];pinch={d:Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])||1,R:V.R};if(down)down.moved=true;cancelAnimationFrame(flyRaf)}}
 function pMove(e){if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&pts.size>=2){const a=[...pts.values()],dd=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1])||1,r=svg.getBoundingClientRect();zoomAt((a[0][0]+a[1][0])/2-r.left,(a[0][1]+a[1][1])/2-r.top,pinch.R*dd/pinch.d);return}
  if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;if(!down.moved&&Math.hypot(dx,dy)<6)return;
  down.moved=true;svg.classList.add('lm-drag');cancelAnimationFrame(flyRaf);const k=57.3/V.R;
  V.lon=down.lon-dx*k/Math.max(.3,Math.cos(down.lat*D));if(down.mouse||c>.5)V.lat=down.lat+dy*k;clampV();viewName='';render()}
 function pUp(e){if(!pts.has(e.pointerId))return;pts.delete(e.pointerId);if(pts.size<2)pinch=null;
  if(pts.size===1){const p=[...pts.values()][0];down={x:p[0],y:p[1],lon:V.lon,lat:V.lat,moved:true,mouse:false};return}
  const d=down;down=null;svg.classList.remove('lm-drag');if(!d||d.moved||e.type==='pointercancel')return;
  const p=local(e);
  if(parcelHit&&Math.hypot(parcelHit.x-p[0],parcelHit.y-p[1])<18){openParcel();return}
  const t=document.elementFromPoint(e.clientX,e.clientY),hgt=t&&t.closest&&t.closest('.lm-hit');
  if(hgt&&svg.contains(hgt)&&(hgt.dataset.view||hgt.dataset.place||hgt.dataset.route||hgt.dataset.sortjump)){if(hgt.dataset.view&&parcelHit&&Math.hypot(parcelHit.x-p[0],parcelHit.y-p[1])<26){openParcel();return}act(hgt);return}
  if(parcelHit&&Math.hypot(parcelHit.x-p[0],parcelHit.y-p[1])<28)openParcel()}
 function onWheel(e){const out=e.deltaY>0;if(out&&V.R<=Rmin*1.001)return;if(!out&&V.R>=Rmax*.999)return;e.preventDefault();cancelAnimationFrame(flyRaf);
  const p=local(e),dy=e.deltaMode===1?e.deltaY*30:e.deltaY;zoomAt(p[0],p[1],V.R*Math.exp(-Math.max(-120,Math.min(120,dy))*(e.ctrlKey?.012:.0022)))}
 function onMapKey(e){const t=e.target.closest&&e.target.closest('.lm-hit');if(t&&(e.key==='Enter'||e.key===' ')){e.preventDefault();act(t)}}
 svg.addEventListener('pointerdown',pDown);svg.addEventListener('pointermove',pMove);svg.addEventListener('pointerup',pUp);svg.addEventListener('pointercancel',pUp);
 svg.addEventListener('wheel',onWheel,{passive:false});svg.addEventListener('keydown',onMapKey);
 function loop(now){if(dead)return;if(now-lastFx>40&&!document.hidden&&wrap.hidden){lastFx=now;fx(now)}loopRaf=requestAnimationFrame(loop)}
 function viewsHTML(){viewsEl.innerHTML=VIEWS.map(v=>'<button data-view="'+esc(v.id)+'" aria-pressed="false">'+esc(v.label)+'</button>').join('')+'<span class="lm-vr"><button class="lm-lay" data-layer="sellers" aria-pressed="'+ui.sellers+'">Sellers</button><button class="lm-zb" data-zoom="-1" aria-label="Zoom out">−</button><button class="lm-zb" data-zoom="1" aria-label="Zoom in">+</button></span>'}
 function resize(){const z=V.R/R0,oldW=W,oldH=H;measure();if(W===oldW&&H===oldH)return;statics();if(viewName){const v=VIEWS.find(x=>x.id===viewName);if(v)V=target(v)}else V.R=z*R0;clampV();render()}
 const ro=typeof ResizeObserver==='function'?new ResizeObserver(resize):null;

 load(data||{});viewsHTML();measure();statics();buildGeom();
 const v0=VIEWS.find(v=>v.id===opts.view)||VIEWS[0];V=target(v0);viewName=v0.id;
 renderPanels();render();
 if(ro)ro.observe(stage);
 if(!RM)loopRaf=requestAnimationFrame(loop);

 return{
  grid(on){if(dead||ui.grid===!!on)return;ui.grid=!!on;renderPanels()},
  update(d){if(dead)return;load(d||{});viewsHTML();measure();buildGeom();renderPanels();render()},
  flyTo(id){flyView(id)},
  show:openStep,
  destroy(){dead=true;cancelAnimationFrame(flyRaf);cancelAnimationFrame(loopRaf);if(ro)ro.disconnect();document.removeEventListener('keydown',onKey);if(root.parentNode)root.parentNode.removeChild(root)}
 };
}
