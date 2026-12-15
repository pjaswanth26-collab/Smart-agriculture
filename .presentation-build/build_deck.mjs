import fs from 'node:fs/promises';
import path from 'node:path';
import { Presentation, PresentationFile } from 'file:///C:/Program%20Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1205-1369-0_26.1205.1369.0_x64__3k8sg7r9htsxt/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';

const ROOT = 'C:/Users/Lenovo/OneDrive/Desktop/Smart-agriculture';
const BUILD = path.join(ROOT, '.presentation-build');
const FINAL = path.join(ROOT, 'presentations', 'AgroNexa_Teacher_Presentation.pptx');
const FONT = 'Arial';
const C = {
  green: '#14532D', forest: '#123B2A', leaf: '#2E7D4F', lime: '#D9F99D',
  cream: '#F7F6EF', white: '#FFFFFF', ink: '#17251D', muted: '#59685E',
  line: '#D8E1D8', pale: '#EAF3E9', gold: '#E9A83B', blue: '#DCECF2',
  coral: '#F4E3D8', soft: '#F0F3ED',
};
const ppt = Presentation.create({ slideSize: { width: 1280, height: 720 } });

function shape(slide, name, x, y, w, h, fill='none', geometry='rect', lineFill='none', lineWidth=0) {
  return slide.shapes.add({ geometry, name, position: { left:x, top:y, width:w, height:h }, fill,
    line: { style:'solid', fill:lineFill, width:lineWidth } });
}
function text(slide, name, value, x, y, w, h, size=18, color=C.ink, bold=false, opts={}) {
  const s = shape(slide,name,x,y,w,h,opts.fill ?? 'none',opts.geometry ?? 'textbox',opts.line ?? 'none',opts.lineWidth ?? 0);
  s.text = value;
  s.text.style = { fontFamily: FONT, typeface: FONT, fontSize:`${size}pt`, color, bold,
    verticalAlignment:'middle', alignment:opts.align ?? 'left', wrap:true,
    insets: opts.insets ?? 0 };
  return s;
}
function base(title, subtitle, page) {
  const s = ppt.slides.add(); s.background.fill = C.cream;
  shape(s,`top-accent-${page}`,0,0,14,720,C.leaf);
  text(s,`slide-title-${page}`,title,70,48,1140,54,30,C.forest,true);
  text(s,`slide-subtitle-${page}`,subtitle,72,108,1125,42,15,C.muted,false);
  shape(s,`title-rule-${page}`,72,161,1136,2,C.line);
  text(s,`footer-${page}`,'AGRONEXA  /  SMART AGRICULTURE PROJECT',72,680,800,20,9,C.muted,true);
  text(s,`page-${page}`,String(page).padStart(2,'0'),1155,678,50,22,10,C.green,true,{align:'right'});
  return s;
}
function label(slide, name, value, x,y,w, color=C.green) {
  text(slide,name,value,x,y,w,23,10,color,true);
}
function bullet(slide, name, value, x,y,w, size=17, color=C.ink) {
  shape(slide,`${name}-dot`,x,y+8,9,9,C.leaf,'ellipse');
  text(slide,name,value,x+22,y,w-22,48,size,color,false);
}
function pill(slide, name, value, x,y,w, fill=C.pale, color=C.green) {
  shape(slide,`${name}-bg`,x,y,w,30,fill,'roundRect');
  text(slide,name,value,x+8,y,w-16,30,10,color,true,{align:'center'});
}
function note(slide, value) { slide.speakerNotes.text = value; }

// 1 — cover
{
  const s = ppt.slides.add(); s.background.fill = C.forest;
  shape(s,'cover-left-panel',0,0,730,720,C.forest);
  shape(s,'cover-art-panel',730,0,550,720,C.cream);
  text(s,'cover-kicker','SMART AGRICULTURE  •  STUDENT PROJECT',76,94,570,30,12,C.lime,true);
  text(s,'cover-title','AgroNexa',72,167,615,86,48,C.white,true);
  text(s,'cover-subtitle','A digital assistant for better farm decisions',76,266,585,84,25,'#E5EFE8',false);
  shape(s,'cover-rule',78,375,95,4,C.gold);
  text(s,'cover-summary','Manage farms, explore crop and soil guidance, screen leaf images, and review weather based irrigation advice.',76,409,560,118,17,C.white,false);
  text(s,'cover-byline','Presented by the AgroNexa Project Team',76,607,560,28,13,'#C4D5C8',false);
  // Editable illustration: a sun, seedling and field rows.
  shape(s,'sun',936,113,112,112,'#F2C45C','ellipse');
  shape(s,'field-ground',744,385,510,335,'#E5EAD6');
  shape(s,'field-band-a',744,420,510,300,'#D5E2C7');
  shape(s,'field-band-b',744,478,510,242,'#C2D7B7');
  shape(s,'field-band-c',744,545,510,175,'#AEC99F');
  for (let i=0;i<7;i++) shape(s,`field-row-${i}`,765,469+i*35,465,3,i%2?C.cream:'#829F72');
  shape(s,'plant-stem',987,264,8,136,C.green);
  shape(s,'plant-leaf-left',936,285,66,31,C.leaf,'ellipse');
  shape(s,'plant-leaf-right',987,250,78,34,C.green,'ellipse');
  shape(s,'plant-leaf-top',969,233,35,60,'#4D9B61','ellipse');
  text(s,'art-caption','SOIL  ·  CROPS  ·  WEATHER',812,644,365,25,12,C.forest,true,{align:'center'});
  note(s,'Opening: “Our project is AgroNexa, a smart agriculture decision-support website. I will explain the problem it addresses, how its features work, and how the parts of the system connect.”');
}

// 2 — purpose
{
  const s=base('The project turns farm information into practical guidance','A single learning platform brings farm records and common decision-support tools together',2);
  label(s,'challenge-label','THE CHALLENGE',78,202,400,C.gold);
  text(s,'challenge-head','Farm decisions rely on several kinds of information',78,235,490,76,26,C.forest,true);
  bullet(s,'challenge-1','Soil nutrients and pH affect which crops may suit a field.',80,332,490,17);
  bullet(s,'challenge-2','Weather and rainfall influence irrigation timing.',80,409,490,17);
  bullet(s,'challenge-3','Farmers need a clear place to keep farm and crop records.',80,486,490,17);
  shape(s,'purpose-panel',650,218,550,365,C.pale,'roundRect');
  label(s,'purpose-label','OUR PROJECT GOAL',687,251,400,C.green);
  text(s,'purpose-head','Make these tools easier to explore in one web app',687,286,462,90,26,C.forest,true);
  text(s,'purpose-body','AgroNexa collects user inputs, sends them to a backend service, and returns farm records or preliminary decision support.',687,398,450,92,17,C.ink,false);
  pill(s,'purpose-badge','BUILT FOR FARMERS & LEARNERS',687,518,270,C.white,C.green);
  note(s,'Explain that the app is a student decision-support prototype. It organizes useful modules but does not replace a soil laboratory, agricultural extension officer, or field expert.');
}

// 3 — feature map
{
  const s=base('Six modules cover farm records and field decisions','The dashboard is the starting point; each module handles one focused task',3);
  const items=[
    ['01','Dashboard','Farm totals, recent advice history, and a weather snapshot.'],
    ['02','Farm management','Register, search, and remove farms with location and soil type.'],
    ['03','Crop management','Record seasonal crops and connect each crop to a farm.'],
    ['04','Crop recommendation','Compare soil and climate inputs with crop profiles.'],
    ['05','Fertilizer guidance','Review N, P, K, and pH status for a selected crop.'],
    ['06','Disease + irrigation','Screen a leaf image and view weather based watering advice.'],
  ];
  const xs=[78,462,846], ys=[207,424];
  items.forEach((it,i)=>{
    const x=xs[i%3], y=ys[Math.floor(i/3)];
    shape(s,`module-${i}-surface`,x,y,350,178,C.white,'roundRect',C.line,1);
    text(s,`module-${i}-num`,it[0],x+20,y+18,56,24,12,C.leaf,true);
    text(s,`module-${i}-title`,it[1],x+20,y+49,310,34,21,C.forest,true);
    text(s,`module-${i}-desc`,it[2],x+20,y+91,310,65,14,C.muted,false);
  });
  note(s,'Walk through the menu from left to right. Mention that Disease Screening and Weather & Irrigation share one combined module card on this slide, but are separate pages in the website.');
}

// 4 — architecture
{
  const s=base('The browser and server work together','React displays the pages; FastAPI processes requests; SQLite keeps records',4);
  const boxes=[
    {x:74,w:245,title:'1  User / browser',desc:'Enters farm details or advisory values in the website.',fill:C.blue},
    {x:374,w:245,title:'2  React frontend',desc:'Shows pages and sends API requests using Axios.',fill:C.pale},
    {x:674,w:245,title:'3  FastAPI backend',desc:'Validates inputs and runs farm, crop, and advisory logic.',fill:'#F7EBD3'},
    {x:974,w:245,title:'4  Database + models',desc:'SQLite saves records; local engines generate guidance.',fill:C.coral},
  ];
  boxes.forEach((b,i)=>{
    shape(s,`arch-${i}-box`,b.x,261,b.w,212,b.fill,'roundRect');
    text(s,`arch-${i}-title`,b.title,b.x+18,292,b.w-36,52,18,C.forest,true);
    text(s,`arch-${i}-desc`,b.desc,b.x+18,354,b.w-36,92,14,C.ink,false);
    if(i<boxes.length-1){
      shape(s,`arch-arrow-${i}`,b.x+b.w+14,354,30,5,C.leaf,'rightArrow');
    }
  });
  text(s,'api-flow-label','Request → response over the local REST API',375,513,540,32,16,C.green,true,{align:'center'});
  text(s,'api-example','Example: the crop page sends N, P, K, pH, temperature, humidity, and rainfall; the server returns a recommended crop and alternatives.',167,563,944,60,15,C.muted,false,{align:'center'});
  note(s,'Explain this sequence as “what happens after a button is clicked.” The frontend sends a request to the API. FastAPI checks it, calls a rule or model, stores history when appropriate, and sends JSON back for React to display.');
}

// 5 — farm and crop advisory
{
  const s=base('Farm data powers two soil and crop tools','Records are stored separately from the advisory calculations',5);
  label(s,'records-label','FARM RECORDS',80,204,400,C.green);
  text(s,'records-head','Keep the field context',80,235,470,52,24,C.forest,true);
  bullet(s,'records-one','A farm stores owner, location, acreage, and soil type.',82,307,485,16);
  bullet(s,'records-two','A seasonal crop belongs to a farm and has a season, area, and status.',82,388,485,16);
  bullet(s,'records-three','Farm and crop pages support basic create, list, and delete actions.',82,469,485,16);
  shape(s,'soil-divider',630,213,2,380,C.line);
  label(s,'advice-label','DECISION SUPPORT',686,204,400,C.gold);
  text(s,'advice-head','Turn measurements into a useful summary',686,235,490,60,24,C.forest,true);
  text(s,'crop-tag','CROP MATCH',688,319,175,29,11,C.green,true,{fill:C.pale,geometry:'roundRect'});
  text(s,'crop-copy','A prediction or agronomic fallback compares soil and climate inputs with crop profiles.',688,360,490,61,15,C.ink,false);
  text(s,'fert-tag','FERTILIZER GUIDANCE',688,446,220,29,11,C.green,true,{fill:C.pale,geometry:'roundRect'});
  text(s,'fert-copy','Rule based checks label N, P, K, and pH as low, suitable, or high and suggest amendments.',688,487,490,66,15,C.ink,false);
  note(s,'Clarify that crop recommendation uses a saved machine-learning model only if a compatible model artifact is present; otherwise, it uses the deterministic crop-profile fallback. Fertilizer guidance compares values with crop-specific rules in code.');
}

// 6 — disease and weather
{
  const s=base('Image screening and weather add more support','Both features return guidance with a clear “check with an expert” limitation',6);
  const cols=[{x:80,w:520,fill:C.pale,title:'Leaf disease screening',tag:'IMAGE INPUT',points:['Upload a JPG, PNG, or WEBP leaf photo.','The backend resizes it to 224 × 224 pixels.','Uses supplied model weights when available; otherwise uses a simple image-feature fallback.']},
    {x:680,w:520,fill:C.blue,title:'Weather and irrigation',tag:'CITY INPUT',points:['Search by city to request current conditions and a short forecast.','An OpenWeatherMap key enables live data.','Without a key, clearly labeled mock data keeps the demo usable.']}];
  cols.forEach((c,j)=>{
    shape(s,`feature-${j}-panel`,c.x,211,c.w,372,c.fill,'roundRect');
    text(s,`feature-${j}-title`,c.title,c.x+28,237,c.w-56,43,22,C.forest,true);
    pill(s,`feature-${j}-tag`,c.tag,c.x+28,291,125,C.white,C.green);
    c.points.forEach((p,i)=>bullet(s,`feature-${j}-point-${i}`,p,c.x+30,346+i*69,c.w-60,15));
  });
  text(s,'limitations-note','Prototype guidance only • Validate disease and fertilizer decisions with local experts and soil testing.',125,612,1030,36,13,C.muted,true,{align:'center'});
  note(s,'Say that an image heuristic is not a trained medical-grade or agriculture-grade diagnostic model. Weather is either live or mock. Mention these limitations honestly during the presentation.');
}

// 7 — live demo
{
  const s=base('A short demo shows the full user journey','Start both servers, open the website, then follow these steps',7);
  const steps=[
    ['01','Open dashboard','Show the modules and system status.'],
    ['02','Add a farm','Enter a name, location, acres, and soil type.'],
    ['03','Add a crop','Link a seasonal crop to the new farm.'],
    ['04','Try an advisory','Use a preset for crop guidance or sample values for fertilizer guidance.'],
    ['05','Check weather','Search Pune; explain whether the source says “live” or “mock.”'],
  ];
  steps.forEach((it,i)=>{
    const y=199+i*87;
    shape(s,`demo-step-dot-${i}`,83,y+5,45,45,i===4?C.gold:C.green,'ellipse');
    text(s,`demo-step-num-${i}`,it[0],83,y+5,45,45,12,C.white,true,{align:'center'});
    text(s,`demo-step-title-${i}`,it[1],155,y,255,31,18,C.forest,true);
    text(s,`demo-step-desc-${i}`,it[2],412,y,740,43,15,C.muted,false);
    if(i<steps.length-1) shape(s,`demo-step-line-${i}`,104,y+51,2,35,C.line);
  });
  text(s,'demo-url','Website: localhost:5173   •   API docs: localhost:8000/docs',155,641,900,28,13,C.green,true);
  note(s,'Demo note: keep two PowerShell windows open. One runs the backend from the backend folder with `python.exe -m uvicorn app.main:app --reload --port 8000`. The other runs the frontend from the frontend folder with `npm.cmd run dev`. Open localhost:5173 for the website.');
}

// 8 — tech, limits, close
{
  const s=base('Built as a working prototype, with clear next steps','The project demonstrates a complete full-stack flow and leaves room for better field validation',8);
  const left={x:78,y:218,w:500};
  label(s,'stack-label','TECHNOLOGY USED',left.x,left.y,450,C.green);
  text(s,'stack-list','React + Vite  ·  FastAPI + Python\nSQLite + SQLAlchemy  ·  Scikit-learn / rule engines',left.x,left.y+42,left.w,88,17,C.forest,true);
  label(s,'working-label','WHAT WORKS IN THE DEMO',left.x,left.y+155,450,C.gold);
  bullet(s,'work-one','Farm and seasonal crop records persist in SQLite.',left.x+2,left.y+191,left.w,15);
  bullet(s,'work-two','The advisory pages respond without optional external services.',left.x+2,left.y+259,left.w,15);
  shape(s,'close-divider',630,218,2,390,C.line);
  label(s,'next-label','NEXT IMPROVEMENTS',687,218,460,C.green);
  bullet(s,'next-one','Test advice with local agronomy experts and real soil reports.',689,262,485,15);
  bullet(s,'next-two','Train and validate disease models using a labeled plant dataset.',689,344,485,15);
  bullet(s,'next-three','Add accounts, access control, backups, and deployment for real users.',689,426,485,15);
  text(s,'thanks','Thank you',687,547,460,46,28,C.forest,true);
  text(s,'questions','Questions?',687,596,460,28,17,C.leaf,true);
  note(s,'Close with: “AgroNexa is a working educational prototype. Its main contribution is connecting farm records, advisory modules, and a web interface in one application. The next step is validating its advice with real agronomic data and experts.”');
}

await fs.mkdir(BUILD,{recursive:true});
await fs.mkdir(path.dirname(FINAL),{recursive:true});
for (let i=0;i<ppt.slides.items.length;i++) {
  const slide=ppt.slides.items[i];
  const png=await ppt.export({slide,format:'png',scale:1});
  await fs.writeFile(path.join(BUILD,`slide-${String(i+1).padStart(2,'0')}.png`),new Uint8Array(await png.arrayBuffer()));
}
const montage=await ppt.export({format:'webp',montage:true});
await fs.writeFile(path.join(BUILD,'montage.webp'),new Uint8Array(await montage.arrayBuffer()));
const candidate=path.join(BUILD,'candidate.pptx');
await (await PresentationFile.exportPptx(ppt)).save(candidate);
console.log(JSON.stringify({candidate,slides:ppt.slides.items.length,final:FINAL}));
